<?php
declare(strict_types=1);

function api_drive_configured(): bool {
    return (getenv('GOOGLE_DRIVE_CLIENT_ID') ?: '') !== '' &&
        (getenv('GOOGLE_DRIVE_CLIENT_SECRET') ?: '') !== '' &&
        (getenv('GOOGLE_DRIVE_REDIRECT_URI') ?: '') !== '' &&
        (getenv('TADABBUR_ENCRYPTION_KEY') ?: '') !== '' &&
        function_exists('curl_init');
}

function api_drive_encryption_key(): string {
    $encoded = getenv('TADABBUR_ENCRYPTION_KEY') ?: '';
    $key = base64_decode($encoded, true);
    if ($key === false || strlen($key) !== 32) {
        throw new RuntimeException('TADABBUR_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
    }
    return $key;
}

function api_drive_encrypt(string $plainText): string {
    $iv = random_bytes(12);
    $tag = '';
    $cipherText = openssl_encrypt(
        $plainText,
        'aes-256-gcm',
        api_drive_encryption_key(),
        OPENSSL_RAW_DATA,
        $iv,
        $tag
    );
    if ($cipherText === false) {
        throw new RuntimeException('Unable to encrypt Google Drive refresh token.');
    }
    return base64_encode($iv . $tag . $cipherText);
}

function api_drive_decrypt(string $encoded): string {
    $payload = base64_decode($encoded, true);
    if ($payload === false || strlen($payload) < 29) {
        throw new RuntimeException('Invalid encrypted Google Drive credential.');
    }
    $iv = substr($payload, 0, 12);
    $tag = substr($payload, 12, 16);
    $cipherText = substr($payload, 28);
    $plainText = openssl_decrypt(
        $cipherText,
        'aes-256-gcm',
        api_drive_encryption_key(),
        OPENSSL_RAW_DATA,
        $iv,
        $tag
    );
    if ($plainText === false) {
        throw new RuntimeException('Unable to decrypt Google Drive refresh token.');
    }
    return $plainText;
}

/**
 * Perform a Google Drive API request. The response body is decoded only after
 * checking the HTTP status; callers must still verify the returned resource.
 */
function api_drive_http(string $method, string $url, string $accessToken, ?string $body = null, ?string $contentType = null): array {
    if (!function_exists('curl_init')) {
        throw new RuntimeException('PHP cURL extension is required for Google Drive backup.');
    }
    $headers = ['Authorization: Bearer ' . $accessToken];
    if ($contentType !== null) {
        $headers[] = 'Content-Type: ' . $contentType;
    }
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => strtoupper($method),
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_TIMEOUT => 120,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    if ($body !== null) {
        curl_setopt($curl, CURLOPT_POSTFIELDS, $body);
    }
    $response = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    if ($response === false) {
        throw new RuntimeException('Google Drive request failed: ' . $error);
    }
    $decoded = json_decode((string) $response, true);
    if ($status < 200 || $status >= 300 || !is_array($decoded)) {
        throw new RuntimeException('Google Drive API returned HTTP ' . $status . '.');
    }
    return $decoded;
}

function api_drive_access_token(PDO $db, int $academyId): string {
    $stmt = $db->prepare(
        'SELECT refresh_token_encrypted FROM academy_drive_credentials WHERE academy_id = ?'
    );
    $stmt->execute([$academyId]);
    $encrypted = $stmt->fetchColumn();
    if (!$encrypted) {
        throw new RuntimeException('GOOGLE_DRIVE_NOT_CONNECTED');
    }

    $refreshToken = api_drive_decrypt((string) $encrypted);
    $curl = curl_init('https://oauth2.googleapis.com/token');
    $post = http_build_query([
        'client_id' => getenv('GOOGLE_DRIVE_CLIENT_ID'),
        'client_secret' => getenv('GOOGLE_DRIVE_CLIENT_SECRET'),
        'refresh_token' => $refreshToken,
        'grant_type' => 'refresh_token',
    ]);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $post,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
    ]);
    $response = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    if ($response === false || $status < 200 || $status >= 300) {
        throw new RuntimeException('Google Drive token refresh failed: ' . ($error ?: 'HTTP ' . $status));
    }
    $decoded = json_decode((string) $response, true);
    if (!is_array($decoded) || empty($decoded['access_token'])) {
        throw new RuntimeException('Google Drive did not return an access token.');
    }
    return (string) $decoded['access_token'];
}

function api_drive_create_archive_folder(string $accessToken, string $academyName): string {
    $folder = api_drive_http(
        'POST',
        'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType',
        $accessToken,
        json_encode([
            'name' => $academyName . ' Audio Archive',
            'mimeType' => 'application/vnd.google-apps.folder',
        ], JSON_UNESCAPED_UNICODE),
        'application/json; charset=UTF-8'
    );
    if (empty($folder['id']) || ($folder['mimeType'] ?? '') !== 'application/vnd.google-apps.folder') {
        throw new RuntimeException('Google Drive archive folder could not be verified.');
    }
    return (string) $folder['id'];
}

function api_drive_upload_and_verify(PDO $db, array $audio, array $academy): string {
    if (!api_drive_configured()) {
        throw new RuntimeException('GOOGLE_DRIVE_NOT_CONFIGURED');
    }

    $credential = $db->prepare(
        'SELECT folder_id FROM academy_drive_credentials WHERE academy_id = ?'
    );
    $credential->execute([(int) $audio['academy_id']]);
    $folderId = (string) $credential->fetchColumn();
    if ($folderId === '') {
        throw new RuntimeException('GOOGLE_DRIVE_NOT_CONNECTED');
    }

    $localPath = api_safe_audio_path((string) $audio['relative_path']);
    if (!is_file($localPath)) {
        throw new RuntimeException('LOCAL_AUDIO_FILE_NOT_FOUND');
    }
    $fileSize = filesize($localPath);
    if ($fileSize === false || (int) $fileSize !== (int) $audio['size_bytes']) {
        throw new RuntimeException('LOCAL_AUDIO_SIZE_MISMATCH');
    }

    $accessToken = api_drive_access_token($db, (int) $audio['academy_id']);
    $fileContent = file_get_contents($localPath);
    if ($fileContent === false) {
        throw new RuntimeException('LOCAL_AUDIO_READ_FAILED');
    }

    $metadata = json_encode([
        'name' => basename((string) $audio['relative_path']),
        'mimeType' => (string) $audio['mime_type'],
        'parents' => [$folderId],
        'appProperties' => [
            'tadabburAudioId' => (string) $audio['id'],
            'academyId' => (string) $audio['academy_id'],
        ],
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $boundary = 'tadabbur_' . bin2hex(random_bytes(18));
    $multipart = '--' . $boundary . "\r\n" .
        "Content-Type: application/json; charset=UTF-8\r\n\r\n" .
        $metadata . "\r\n" .
        '--' . $boundary . "\r\n" .
        'Content-Type: ' . $audio['mime_type'] . "\r\n\r\n" .
        $fileContent . "\r\n" .
        '--' . $boundary . "--\r\n";

    $uploaded = api_drive_http(
        'POST',
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,mimeType,parents,trashed,appProperties',
        $accessToken,
        $multipart,
        'multipart/related; boundary=' . $boundary
    );
    $driveId = (string) ($uploaded['id'] ?? '');
    if ($driveId === '') {
        throw new RuntimeException('Google Drive upload did not return a file ID.');
    }

    // Verify the remote object independently before marking the backup safe.
    $verified = api_drive_http(
        'GET',
        'https://www.googleapis.com/drive/v3/files/' . rawurlencode($driveId) .
            '?fields=id,name,size,mimeType,parents,trashed,appProperties',
        $accessToken
    );
    $parents = $verified['parents'] ?? [];
    $properties = $verified['appProperties'] ?? [];
    if (
        ($verified['id'] ?? '') !== $driveId ||
        (int) ($verified['size'] ?? -1) !== (int) $audio['size_bytes'] ||
        !empty($verified['trashed']) ||
        !in_array($folderId, $parents, true) ||
        ($properties['tadabburAudioId'] ?? '') !== (string) $audio['id'] ||
        ($properties['academyId'] ?? '') !== (string) $audio['academy_id']
    ) {
        throw new RuntimeException('Google Drive backup verification failed; local original retained.');
    }

    return $driveId;
}
