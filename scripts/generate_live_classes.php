<?php
declare(strict_types=1);

/**
 * cPanel Cron: generate the next 8 days of Fajr/Maghrib live audio sessions.
 * Run from CLI only; all database and audio data remain outside the web root.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../public/api/lib.php';

$db = api_db();
$academies = $db->query("SELECT id FROM academies WHERE status = 'approved' ORDER BY id")->fetchAll(PDO::FETCH_COLUMN);
$created = 0;
$failed = 0;
$details = [];

foreach ($academies as $academyIdValue) {
    $academyId = (int) $academyIdValue;
    $settings = $db->prepare('SELECT timezone FROM academy_live_settings WHERE academy_id = ?');
    $settings->execute([$academyId]);
    $timezoneName = (string) ($settings->fetchColumn() ?: 'Asia/Dhaka');

    try {
        $timezone = new DateTimeZone($timezoneName);
        $today = new DateTimeImmutable('today', $timezone);
    } catch (Throwable $e) {
        $failed++;
        error_log('Live schedule skipped for academy ' . $academyId . ': invalid timezone.');
        continue;
    }

    for ($offset = 0; $offset <= 7; $offset++) {
        $date = $today->modify('+' . $offset . ' days')->format('Y-m-d');
        try {
            api_live_create_daily_sessions($db, $academyId, $date);
            $created += 2;
        } catch (Throwable $e) {
            $failed++;
            error_log('Live schedule generation failed for academy ' . $academyId . ' on ' . $date . ': ' . $e->getMessage());
        }
    }

    $details[] = ['academyId' => $academyId, 'timezone' => $timezoneName];
}

echo json_encode([
    'ok' => $failed === 0,
    'academies' => count($academies),
    'sessionsEnsured' => $created,
    'failures' => $failed,
    'details' => $details,
    'runAt' => api_now(),
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . PHP_EOL;

if ($failed > 0) {
    exit(1);
}
