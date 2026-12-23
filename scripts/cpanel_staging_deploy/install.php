<?php
declare(strict_types=1);
require_once __DIR__ . '/DeployManager.php';

function staging_deploy_manager(): TadabburStagingDeploy {
    $home = dirname(__DIR__, 3);
    $parent = dirname(__DIR__, 2);
    return new TadabburStagingDeploy(
        __DIR__,
        $parent . DIRECTORY_SEPARATOR . 'academy-update',
        $home . DIRECTORY_SEPARATOR . 'tadabbur-enterprise-private' . DIRECTORY_SEPARATOR . 'academy-update' . DIRECTORY_SEPARATOR . 'data'
    );
}
function h(string $value): string { return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

$message = '';
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!hash_equals('INSTALL-STAGING', (string)($_POST['confirm'] ?? ''))) {
        $error = 'Confirmation text did not match.';
    } else {
        try {
            $state = staging_deploy_manager()->install();
            $message = 'Install completed. Previous app and database snapshot are retained for Restore.';
        } catch (Throwable $e) { $error = $e->getMessage(); }
    }
}
?>
<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Academy staging deployment</title><body style="font:16px system-ui;max-width:720px;margin:40px auto;padding:0 18px">
<h1>Academy staging deployment</h1>
<p>This tool targets only the sibling <code>academy-update</code> staging folder and its private staging database. It does not target the Live Academy folder.</p>
<?php if ($message !== ''): ?><p style="color:green"><?=h($message)?></p><?php endif ?>
<?php if ($error !== ''): ?><p style="color:#b91c1c"><?=h($error)?></p><?php endif ?>
<form method="post"><label>Type <code>INSTALL-STAGING</code> to confirm<br><input name="confirm" required autocomplete="off"></label><p><button type="submit">Create snapshot and install staging update</button></p></form>
<p><a href="restore.php">Restore previous staging version</a></p></body></html>
