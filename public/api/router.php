<?php
declare(strict_types=1);

/*
 * Stable API entry point for shared hosting where direct execution of
 * index.php with a query string may be restricted by server configuration.
 * Keep the route in the query string and include the main API controller.
 */
$route = $_GET['route'] ?? '';

if (!is_string($route)) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'INVALID_ROUTE']);
    exit;
}

$route = trim($route, "/\\");
if ($route === '' || preg_match('/^[a-zA-Z0-9_\/-]+$/', $route) !== 1) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'INVALID_ROUTE']);
    exit;
}

require __DIR__ . '/index.php';
