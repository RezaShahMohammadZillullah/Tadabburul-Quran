<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
$message = '';
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!staging_verify_csrf() || !hash_equals('RESTORE-STAGING', (string)($_POST['confirm'] ?? ''))) {
        $error = 'Confirmation text did not match.';
    } else {
        try {
            staging_deploy_manager()->restore();
            $message = 'Previous staging web app and database snapshot have been restored.';
        } catch (Throwable $e) { $error = $e->getMessage(); }
    }
}
?>
<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Restore Academy staging</title><body style="font:16px system-ui;max-width:720px;margin:40px auto;padding:0 18px">
<h1>Restore previous Academy staging version</h1>
<p>This restores the retained staging web directory and the private SQLite database snapshot. The currently installed web directory is retained as a failed-version folder.</p>\n<p><strong>Important:</strong> the database is rewound to the snapshot taken before installation. Staging records created or changed after installation will be discarded by this restore.</p>
<?php if ($message !== ''): ?><p style="color:green"><?=staging_deploy_h($message)?></p><?php endif ?>
<?php if ($error !== ''): ?><p style="color:#b91c1c"><?=staging_deploy_h($error)?></p><?php endif ?>
<form method="post"><input type="hidden" name="csrf" value="<?=staging_deploy_h(staging_csrf_token())?>"><label>Type <code>RESTORE-STAGING</code> to confirm<br><input name="confirm" required autocomplete="off"></label><p><button type="submit">Restore previous version</button></p></form>
<p><a href="install.php">Back to installer</a></p></body></html>
