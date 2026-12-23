<?php
declare(strict_types=1);
require_once __DIR__ . '/DeployManager.php';

function staging_deploy_manager(): TadabburStagingDeploy {
    // In the deployed package __DIR__ is /public_html/academy/academy-update-deploy.
    $deployDir = __DIR__;
    $academyRoot = dirname($deployDir);
    $home = dirname($deployDir, 3);
    return new TadabburStagingDeploy(
        $deployDir,
        $academyRoot . DIRECTORY_SEPARATOR . 'academy-update',
        $home . DIRECTORY_SEPARATOR . 'tadabbur-enterprise-private' . DIRECTORY_SEPARATOR . 'academy-update' . DIRECTORY_SEPARATOR . 'data'
    );
}
function staging_deploy_h(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_name('TADABBUR_DEPLOY_SESSION');
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    $cookiePath = rtrim(dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    session_set_cookie_params([
        'httponly' => true,
        'secure' => $secure,
        'samesite' => 'Strict',
        'path' => $cookiePath,
    ]);
    session_start();
}
function staging_csrf_token(): string {
    if (!isset($_SESSION['staging_deploy_csrf']) || !is_string($_SESSION['staging_deploy_csrf'])) {
        $_SESSION['staging_deploy_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['staging_deploy_csrf'];
}
function staging_verify_csrf(): bool {
    $sent = (string)($_POST['csrf'] ?? '');
    return isset($_SESSION['staging_deploy_csrf']) &&
        is_string($_SESSION['staging_deploy_csrf']) &&
        hash_equals($_SESSION['staging_deploy_csrf'], $sent);
}
