<?php
declare(strict_types=1);

$path = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
if (preg_match('#^/api(?:/|$)#', $path)) {
    require __DIR__ . '/index.php';
    return true;
}
return false;
