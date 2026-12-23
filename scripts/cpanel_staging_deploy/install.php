<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
$message = '';
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!staging_verify_csrf() || !hash_equals('INSTALL-STAGING', (string)($_POST['confirm'] ?? ''))) {
        $error = 'Confirmation text did not match.';
    } else {
        try {
            staging_deploy_manager()->install();
            $message = 'Install completed. Previous app and database snapshot are retained for Restore.';
        } catch (Throwable $e) { $error = $e->getMessage(); }
    }
}
?>
<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Academy staging deployment</title><body style="font:16px system-ui;max-width:720px;margin:40px auto;padding:0 18px">
<h1>Academy staging deployment</h1>
<p>This tool targets only the sibling <code>academy-update</code> staging folder and its private staging database. It does not target the Live Academy folder.</p>
<?php if ($message !== ''): ?><p style="color:green"><?=staging_deploy_h($message)?></p><?php endif ?>
<?php if ($error !== ''): ?><p style="color:#b91c1c"><?=staging_deploy_h($error)?></p><?php endif ?>
<form method="post"><input type="hidden" name="csrf" value="<?=staging_deploy_h(staging_csrf_token())?>"><label>Type <code>INSTALL-STAGING</code> to confirm<br><input name="confirm" required autocomplete="off"></label><p><button type="submit">Create snapshot and install staging update</button></p></form>
<p><a href="restore.php">Restore previous staging version</a></p></body></html>
