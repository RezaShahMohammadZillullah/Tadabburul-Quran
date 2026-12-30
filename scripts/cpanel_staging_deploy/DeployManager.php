<?php
declare(strict_types=1);

/**
 * Atomic web-tree swap and SQLite snapshot/restore for the Academy staging app.
 * This class deliberately knows only the staging paths supplied by its caller.
 */
final class TadabburStagingDeploy
{
    public function __construct(
        private string $deployDir,
        private string $targetDir,
        private string $privateDataDir
    ) {
        $this->deployDir = rtrim($this->deployDir, DIRECTORY_SEPARATOR);
        $this->targetDir = rtrim($this->targetDir, DIRECTORY_SEPARATOR);
        $this->privateDataDir = rtrim($this->privateDataDir, DIRECTORY_SEPARATOR);
    }

    public function install(): array
    {
        $lock = $this->acquireLock();
        try { return $this->installLocked(); }
        finally { flock($lock, LOCK_UN); fclose($lock); }
    }

    private function installLocked(): array
    {
        $this->assertEnvironment();
        $payload = $this->deployDir . DIRECTORY_SEPARATOR . 'payload';
        $dbPath = $this->privateDataDir . DIRECTORY_SEPARATOR . 'academy.sqlite';
        if (!is_dir($payload) || !is_file($payload . '/index.html') || !is_file($payload . '/api/index.php') || !is_file($payload . '/api/lib.php')) {
            throw new RuntimeException('Deployment payload is incomplete.');
        }
        if (!is_file($dbPath) || !is_writable($this->privateDataDir) || !is_writable($dbPath)) {
            throw new RuntimeException('Existing staging database is missing or not writable; no files were changed.');
        }
        if (is_file($this->deployDir . '/state.json')) {
            throw new RuntimeException('A deployment state already exists. Use Restore or remove the deployment package after verification.');
        }

        $id = gmdate('Ymd-His') . '-' . bin2hex(random_bytes(4));
        $backupRoot = dirname($this->privateDataDir) . DIRECTORY_SEPARATOR . 'academy-update-deploy-backups';
        $backupDir = $backupRoot . DIRECTORY_SEPARATOR . $id;
        $rollbackDir = dirname($this->targetDir) . DIRECTORY_SEPARATOR . 'academy-update.__rollback_' . $id;
        if (!is_dir($backupRoot) && !mkdir($backupRoot, 0700, true) && !is_dir($backupRoot)) {
            throw new RuntimeException('Cannot create private rollback directory.');
        }
        if (!mkdir($backupDir, 0700, true)) {
            throw new RuntimeException('Cannot create database snapshot directory.');
        }
        $requiredBytes = max(5 * 1024 * 1024, (int)filesize($dbPath) + 2 * 1024 * 1024);
        $freeBytes = @disk_free_space($backupRoot);
        if ($freeBytes !== false && $freeBytes < $requiredBytes) {
            @rmdir($backupDir);
            throw new RuntimeException('Not enough free space for a safe SQLite snapshot; no app files were changed.');
        }
        $snapshot = $backupDir . DIRECTORY_SEPARATOR . 'academy.sqlite';
        $this->sqliteBackup($dbPath, $snapshot);
        $state = [
            'version' => 1,
            'id' => $id,
            'target_dir' => $this->targetDir,
            'rollback_dir' => $rollbackDir,
            'database_path' => $dbPath,
            'database_snapshot' => $snapshot,
            'created_at' => gmdate(DATE_ATOM),
            'web_swap_complete' => false,
            'database_snapshot_verified' => true,
        ];
        $this->writeState($state);

        if (!is_dir($this->targetDir) || file_exists($rollbackDir)) {
            throw new RuntimeException('Expected existing staging app or a clean rollback destination was not found.');
        }
        if (!rename($this->targetDir, $rollbackDir)) {
            throw new RuntimeException('Could not move current staging app to rollback location.');
        }
        if (!rename($payload, $this->targetDir)) {
            @rename($rollbackDir, $this->targetDir);
            throw new RuntimeException('Could not activate new app; previous staging app was moved back.');
        }
        $state['web_swap_complete'] = true;
        $this->writeState($state);
        return $state;
    }

    public function restore(): array
    {
        $lock = $this->acquireLock();
        try { return $this->restoreLocked(); }
        finally { flock($lock, LOCK_UN); fclose($lock); }
    }

    private function restoreLocked(): array
    {
        $this->assertEnvironment();
        $state = $this->readState();
        foreach (['target_dir', 'rollback_dir', 'database_path', 'database_snapshot'] as $key) {
            if (!isset($state[$key]) || !is_string($state[$key])) {
                throw new RuntimeException('Deployment state is invalid.');
            }
        }
        if ($state['target_dir'] !== $this->targetDir ||
            dirname($state['rollback_dir']) !== dirname($this->targetDir) ||
            !str_starts_with($state['rollback_dir'], dirname($this->targetDir) . DIRECTORY_SEPARATOR . 'academy-update.__rollback_') ||
            $state['database_path'] !== $this->privateDataDir . DIRECTORY_SEPARATOR . 'academy.sqlite' ||
            !str_starts_with($state['database_snapshot'], dirname($this->privateDataDir) . DIRECTORY_SEPARATOR . 'academy-update-deploy-backups' . DIRECTORY_SEPARATOR)) {
            throw new RuntimeException('Deployment state points outside the permitted staging locations.');
        }
        if (!is_dir($state['rollback_dir']) || !is_file($state['database_snapshot']) || !is_file($state['database_path'])) {
            throw new RuntimeException('Rollback web tree or database snapshot is missing.');
        }

        $failedDir = dirname($this->targetDir) . DIRECTORY_SEPARATOR . 'academy-update.__failed_' . $state['id'];
        if (file_exists($failedDir)) {
            throw new RuntimeException('A failed-app holding directory already exists.');
        }
        if (!rename($this->targetDir, $failedDir)) {
            throw new RuntimeException('Could not move current staging app aside for restore.');
        }
        if (!rename($state['rollback_dir'], $this->targetDir)) {
            @rename($failedDir, $this->targetDir);
            throw new RuntimeException('Could not restore previous web app; current app was moved back.');
        }
        try {
            $this->sqliteBackup($state['database_snapshot'], $state['database_path']);
        } catch (Throwable $e) {
            @rename($this->targetDir, $state['rollback_dir']);
            @rename($failedDir, $this->targetDir);
            throw new RuntimeException('Database restore failed; web app swap was reversed. ' . $e->getMessage(), 0, $e);
        }
        $state['restored_at'] = gmdate(DATE_ATOM);
        $state['failed_app_dir'] = $failedDir;
        $this->writeState($state);
        return $state;
    }

    private function acquireLock()
    {
        $path = $this->deployDir . DIRECTORY_SEPARATOR . '.deploy.lock';
        $handle = @fopen($path, 'c');
        if ($handle === false || !flock($handle, LOCK_EX | LOCK_NB)) {
            if (is_resource($handle)) fclose($handle);
            throw new RuntimeException('Another staging deployment or restore is already running.');
        }
        @chmod($path, 0600);
        return $handle;
    }

    private function assertEnvironment(): void
    {
        if (!class_exists(SQLite3::class)) {
            throw new RuntimeException('PHP SQLite3 extension is required.');
        }
        $deployReal = realpath($this->deployDir);
        $parentReal = realpath(dirname($this->targetDir));
        if ($deployReal === false || $parentReal === false || dirname($deployReal) !== $parentReal ||
            !in_array(basename($deployReal), ['academy-update-deploy', 'academy-update-deploy-v4'], true) || basename($this->targetDir) !== 'academy-update') {
            throw new RuntimeException('Unexpected deployment path; only an approved Academy staging deployment folder and its sibling staging app are allowed.');
        }
        $privateRootPath = dirname(dirname($this->privateDataDir));
        $privateRootReal = realpath($privateRootPath);
        $privateDataReal = realpath($this->privateDataDir);
        $expectedPrivateData = $privateRootReal === false
            ? ''
            : $privateRootReal . DIRECTORY_SEPARATOR . 'academy-update' . DIRECTORY_SEPARATOR . 'data';
        if (is_link($this->deployDir) || is_link($this->targetDir) ||
            is_link($privateRootPath) || is_link(dirname($this->privateDataDir)) ||
            is_link($this->privateDataDir) || is_link($this->privateDataDir . DIRECTORY_SEPARATOR . 'academy.sqlite')) {
            throw new RuntimeException('Symbolic links are not allowed in deployment paths.');
        }
        if ($privateRootReal === false || basename($privateRootReal) !== 'tadabbur-enterprise-private' ||
            $privateDataReal === false || $privateDataReal !== $expectedPrivateData) {
            throw new RuntimeException('Private database path must resolve to the Academy staging data directory.');
        }
        if (!is_dir($this->privateDataDir) || !is_writable($this->privateDataDir)) {
            throw new RuntimeException('Private staging data directory is not writable.');
        }
    }

    private function sqliteBackup(string $sourcePath, string $destinationPath): void
    {
        $source = new SQLite3($sourcePath, SQLITE3_OPEN_READONLY);
        $destination = new SQLite3($destinationPath, SQLITE3_OPEN_READWRITE | SQLITE3_OPEN_CREATE);
        try {
            $source->busyTimeout(10000);
            $destination->busyTimeout(10000);
            if (!$source->backup($destination)) {
                throw new RuntimeException('SQLite online backup API returned false.');
            }
            $check = $destination->querySingle('PRAGMA integrity_check');
            if ($check !== 'ok') {
                throw new RuntimeException('SQLite integrity check failed: ' . (string)$check);
            }
            $destination->exec('PRAGMA wal_checkpoint(TRUNCATE)');
        } finally {
            $source->close();
            $destination->close();
        }
        if (!is_file($destinationPath) || filesize($destinationPath) < 100) {
            throw new RuntimeException('SQLite snapshot is missing or unexpectedly small.');
        }
    }

    private function writeState(array $state): void
    {
        $json = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $tmp = $this->deployDir . '/state.json.tmp';
        if (file_put_contents($tmp, $json, LOCK_EX) === false || !rename($tmp, $this->deployDir . '/state.json')) {
            throw new RuntimeException('Could not persist deployment state.');
        }
        @chmod($this->deployDir . '/state.json', 0600);
    }

    private function readState(): array
    {
        $path = $this->deployDir . '/state.json';
        if (!is_file($path) || is_link($path)) {
            throw new RuntimeException('No valid deployment state exists.');
        }
        $state = json_decode((string)file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($state)) {
            throw new RuntimeException('Deployment state is unreadable.');
        }
        return $state;
    }
}
