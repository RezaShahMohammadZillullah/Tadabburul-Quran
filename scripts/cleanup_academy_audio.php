<?php
declare(strict_types=1);

// This maintenance job must only be run by cPanel Cron / PHP CLI.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__) . '/public/api/lib.php';

$db = api_db();
$now = api_now();
$stmt = $db->prepare(
    'SELECT id, academy_id, relative_path, backup_status, drive_file_id
     FROM audio_files
     WHERE expires_at <= ? AND deleted_at IS NULL
     ORDER BY expires_at'
);
$stmt->execute([$now]);
$rows = $stmt->fetchAll();

$deleted = 0;
$deferred = 0;
$failed = 0;

foreach ($rows as $row) {
    // If a Drive backup was requested, never delete the local original until
    // the server has verified the remote Drive file and its byte size.
    if (in_array($row['backup_status'], ['pending', 'failed'], true)) {
        $deferred++;
        error_log(
            'Tadabbur audio cleanup deferred: backup not verified; audio_id=' .
            $row['id'] . '; backup_status=' . $row['backup_status']
        );
        continue;
    }

    try {
        $path = api_safe_audio_path((string) $row['relative_path']);
        if (is_file($path) && !unlink($path)) {
            throw new RuntimeException('Unable to delete expired audio file.');
        }
        $db->prepare('UPDATE audio_files SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL')
            ->execute([$now, $row['id']]);
        api_audit(
            $db,
            (int) $row['academy_id'],
            null,
            'audio.expired_deleted',
            'audio',
            (string) $row['id'],
            [
                'backupStatus' => $row['backup_status'],
                'driveFileId' => $row['drive_file_id'],
            ]
        );
        $deleted++;
    } catch (Throwable $e) {
        $failed++;
        error_log('Tadabbur audio cleanup failed for ' . $row['id'] . ': ' . $e->getMessage());
    }
}

echo json_encode([
    'ok' => $failed === 0,
    'checked' => count($rows),
    'deleted' => $deleted,
    'deferredBackupNotVerified' => $deferred,
    'failed' => $failed,
    'runAt' => $now,
], JSON_UNESCAPED_SLASHES) . PHP_EOL;

if ($failed > 0) {
    exit(1);
}
