<?php
declare(strict_types=1);

/*
 * Shared-hosting front controller.
 * Supports both query routes (?route=csrf) and rewritten paths (/api/csrf).
 * Route parsing and validation are centralized in index.php.
 */

$route = $_GET['route'] ?? '';

if (!is_string($route)) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'INVALID_ROUTE']);
    exit;
}

$route = trim($route, "/\\");
if ($route !== '' && preg_match('/^[a-zA-Z0-9_\/-]+$/', $route) !== 1) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'INVALID_ROUTE']);
    exit;
}

require __DIR__ . '/index.php';
