<?php
declare(strict_types=1);

/*
 * TEMPORARY Academy API diagnostic.
 * Remove this file after troubleshooting; it reports sanitized startup errors.
 */
ini_set('display_errors', '0');
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');

$stage = 'startup';
ob_start();

function academy_diag_output(array $data, int $status = 200): never {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

register_shutdown_function(static function () use (&$stage): void {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR], true)) {
        academy_diag_output([
            'ok' => false,
            'stage' => $stage,
            'kind' => 'PHP_FATAL',
            'message' => $error['message'],
            'file' => basename($error['file']),
            'line' => $error['line'],
        ], 500);
    }
});

try {
    $stage = 'load_lib';
    require_once __DIR__ . '/lib.php';

    $stage = 'load_drive';
    require_once __DIR__ . '/drive.php';

    $stage = 'check_private_config';
    $enabled = getenv('TADABBUR_ENTERPRISE_ENABLED');
    if ($enabled !== '1') {
        academy_diag_output([
            'ok' => false,
            'stage' => $stage,
            'kind' => 'CONFIG',
            'enterprise_enabled' => $enabled === false ? 'not_set' : 'not_enabled',
        ], 503);
    }

    $stage = 'connect_database';
    $db = api_db();

    $stage = 'run_csrf_route';
    $_GET['route'] = 'csrf';
    $_SERVER['REQUEST_METHOD'] = 'GET';
    require __DIR__ . '/index.php';

    academy_diag_output([
        'ok' => true,
        'stage' => 'complete',
        'message' => 'The API controller returned without a response.',
    ], 200);
} catch (Throwable $e) {
    academy_diag_output([
        'ok' => false,
        'stage' => $stage,
        'kind' => get_class($e),
        'message' => $e->getMessage(),
        'file' => basename($e->getFile()),
        'line' => $e->getLine(),
    ], 500);
}
