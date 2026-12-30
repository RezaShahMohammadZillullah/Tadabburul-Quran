<?php
declare(strict_types=1);
require_once __DIR__ . '/../scripts/cpanel_staging_deploy/DeployManager.php';

function expect(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException('FAIL: ' . $message);
}
function removeTree(string $path): void {
    if (!is_dir($path)) { @unlink($path); return; }
    foreach (scandir($path) ?: [] as $item) {
        if ($item === '.' || $item === '..') continue;
        $child = $path . DIRECTORY_SEPARATOR . $item;
        is_dir($child) && !is_link($child) ? removeTree($child) : @unlink($child);
    }
    @rmdir($path);
}
if (!class_exists(SQLite3::class)) {
    fwrite(STDERR, "SQLite3 extension is required for staging deploy integration tests.\n");
    exit(2);
}
$root = sys_get_temp_dir() . '/tadabbur-deploy-test-' . bin2hex(random_bytes(5));
$academy = $root . '/public_html/academy';
$deploy = $academy . '/academy-update-deploy-v4';
$target = $academy . '/academy-update';
$data = $root . '/tadabbur-enterprise-private/academy-update/data';
mkdir($deploy, 0700, true);
mkdir($target, 0700, true);
mkdir($data, 0700, true);
file_put_contents($target . '/version.txt', 'old-release');

$db = new SQLite3($data . '/academy.sqlite');
$db->exec('CREATE TABLE proof (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
$db->exec("INSERT INTO proof(value) VALUES ('before')");
$db->close();

try {
    $manager = new TadabburStagingDeploy($deploy, $target, $data);
    try {
        $manager->install();
        throw new RuntimeException('FAIL: incomplete payload was unexpectedly accepted');
    } catch (RuntimeException $e) {
        expect(is_file($target . '/version.txt'), 'preflight rejection leaves the previous app untouched');
    }
    mkdir($deploy . '/payload/api', 0700, true);
    file_put_contents($deploy . '/payload/index.html', 'new-index');
    file_put_contents($deploy . '/payload/api/index.php', '<?php // new API');
    file_put_contents($deploy . '/payload/api/lib.php', '<?php // new API library');
    $state = $manager->install();
    expect(is_file($target . '/index.html'), 'new web payload activated');
    expect(!file_exists($target . '/version.txt'), 'old app is no longer active');
    expect(is_dir($state['rollback_dir']), 'old web tree retained');
    expect(is_file($state['database_snapshot']), 'SQLite snapshot created outside document root');

    $db = new SQLite3($data . '/academy.sqlite');
    $db->exec("INSERT INTO proof(value) VALUES ('after')");
    $db->close();

    $restored = $manager->restore();
    expect(is_file($target . '/version.txt'), 'old web tree restored');
    expect(!file_exists($target . '/index.html'), 'new web tree moved aside');
    $db = new SQLite3($data . '/academy.sqlite', SQLITE3_OPEN_READONLY);
    $values = [];
    $result = $db->query('SELECT value FROM proof ORDER BY id');
    while ($row = $result->fetchArray(SQLITE3_ASSOC)) $values[] = $row['value'];
    $db->close();
    expect($values === ['before'], 'database restored to exact pre-deployment snapshot');
    expect(isset($restored['restored_at']), 'restore state timestamp recorded');

    // A symlinked private staging parent must be rejected before any app/database change.
    $unsafeRoot = $root . '/unsafe';
    $unsafeAcademy = $unsafeRoot . '/public_html/academy';
    $unsafeDeploy = $unsafeAcademy . '/academy-update-deploy';
    $unsafeTarget = $unsafeAcademy . '/academy-update';
    $unsafePrivateRoot = $unsafeRoot . '/tadabbur-enterprise-private';
    $outside = $unsafeRoot . '/outside';
    mkdir($unsafeDeploy, 0700, true);
    mkdir($unsafeTarget, 0700, true);
    mkdir($unsafePrivateRoot, 0700, true);
    mkdir($outside . '/data', 0700, true);
    file_put_contents($unsafeTarget . '/version.txt', 'protected-release');
    expect(symlink($outside, $unsafePrivateRoot . '/academy-update'), 'test symlink could be created');
    $unsafeManager = new TadabburStagingDeploy(
        $unsafeDeploy,
        $unsafeTarget,
        $unsafePrivateRoot . '/academy-update/data'
    );
    try {
        $unsafeManager->install();
        throw new RuntimeException('FAIL: symlinked private database path was unexpectedly accepted');
    } catch (RuntimeException $e) {
        expect(str_contains($e->getMessage(), 'Symbolic links'), 'symlinked private path is rejected');
        expect(is_file($unsafeTarget . '/version.txt'), 'symlink rejection leaves the staging app untouched');
    }

    echo "PASS: unsafe preflight rejection, staging web swap, private SQLite snapshot, and full web+database restore.\n";
} finally {
    removeTree($root);
}
