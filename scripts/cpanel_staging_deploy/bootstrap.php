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
