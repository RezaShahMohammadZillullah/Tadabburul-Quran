<?php
declare(strict_types=1);

/**
 * Database driver layer (coaching-center branch, phase P3).
 *
 * Default is SQLite exactly as before (ACADEMY_DB_DRIVER unset or "sqlite").
 * Set ACADEMY_DB_DRIVER=mysql (plus ACADEMY_DB_HOST/PORT/NAME/USER/PASS or ACADEMY_DB_SOCKET)
 * in the private config.php to run one institute on MySQL/MariaDB.
 *
 * The API code keeps its SQLite-flavoured SQL; the MySQL connection rewrites the few
 * dialect differences on the fly (see api_sql_to_mysql) and installs schema.mysql.sql.
 */

function api_db_driver(): string {
    $driver = strtolower(trim((string) (getenv('ACADEMY_DB_DRIVER') ?: 'sqlite')));
    return $driver === 'mysql' ? 'mysql' : 'sqlite';
}

function api_db_is_mysql(): bool {
    return api_db_driver() === 'mysql';
}

/** True when a PDOException means "unique/duplicate value" on either driver. */
function api_db_is_unique_violation(Throwable $e): bool {
    $message = $e->getMessage();
    if (str_contains($message, 'UNIQUE constraint failed')) return true;      // SQLite
    if ($e instanceof PDOException) {
        $info = $e->errorInfo;
        if (is_array($info) && (int) ($info[1] ?? 0) === 1062) return true;  // MySQL ER_DUP_ENTRY
    }
    return str_contains($message, 'Duplicate entry');
}

/**
 * Translate the SQLite constructs used by the API into MySQL. Pure function (unit-tested).
 */
function api_sql_to_mysql(string $sql): string {
    // INSERT OR IGNORE / REPLACE
    $sql = preg_replace('/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i', 'INSERT IGNORE INTO', $sql);
    $sql = preg_replace('/\bINSERT\s+OR\s+REPLACE\s+INTO\b/i', 'REPLACE INTO', $sql);

    // ON CONFLICT(cols) DO NOTHING -> INSERT IGNORE
    if (preg_match('/\bON\s+CONFLICT\s*\([^)]*\)\s*DO\s+NOTHING\b/i', $sql)) {
        $sql = preg_replace('/\bON\s+CONFLICT\s*\([^)]*\)\s*DO\s+NOTHING\b/i', '', $sql);
        $sql = preg_replace('/^(\s*)INSERT\s+INTO\b/i', '$1INSERT IGNORE INTO', $sql);
    }
    // ON CONFLICT(cols) DO UPDATE SET a=excluded.a  -> ON DUPLICATE KEY UPDATE a=VALUES(a)
    $sql = preg_replace_callback(
        '/\bON\s+CONFLICT\s*\([^)]*\)\s*DO\s+UPDATE\s+SET\b(.*)$/is',
        static function (array $m): string {
            $assignments = preg_replace('/\bexcluded\.(\w+)/i', 'VALUES($1)', $m[1]);
            return 'ON DUPLICATE KEY UPDATE' . $assignments;
        },
        $sql
    );

    // printf('%06d', expr) -> LPAD(expr, 6, '0')
    $sql = preg_replace("/printf\\(\\s*'%0(\\d+)d'\\s*,\\s*([^()]+?)\\s*\\)/i", "LPAD($2,$1,'0')", $sql);
    // strftime('%s', expr) -> UNIX_TIMESTAMP(<iso text without T/Z>)
    $sql = preg_replace(
        "/strftime\\(\\s*'%s'\\s*,\\s*([A-Za-z0-9_.]+)\\s*\\)/i",
        "UNIX_TIMESTAMP(REPLACE(REPLACE($1,'T',' '),'Z',''))",
        $sql
    );
    // scalar MAX(0, x) -> GREATEST(0, x)   (aggregate MAX(col) has no comma)
    $sql = preg_replace('/\bMAX\(\s*(-?\d+)\s*,/i', 'GREATEST($1,', $sql);
    // CAST(x AS INTEGER) -> CAST(x AS SIGNED)
    $sql = preg_replace('/\bAS\s+INTEGER\s*\)/i', 'AS SIGNED)', $sql);
    // COLLATE NOCASE -> utf8mb4_unicode_ci
    $sql = preg_replace('/\bCOLLATE\s+NOCASE\b/i', 'COLLATE utf8mb4_unicode_ci', $sql);

    return $sql;
}

/** Statement that binds PHP ints/null/bool with their real types (needed for LIMIT ? on MySQL). */
final class ApiMysqlStatement extends PDOStatement {
    protected function __construct() {}

    public function execute(?array $params = null): bool {
        if ($params === null) return parent::execute();
        foreach (array_values($params) as $i => $value) {
            $type = match (true) {
                is_int($value) => PDO::PARAM_INT,
                is_bool($value) => PDO::PARAM_BOOL,
                $value === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            };
            if (is_bool($value)) $value = $value ? 1 : 0;
            $this->bindValue($i + 1, $value, $type);
        }
        return parent::execute();
    }
}

final class ApiMysqlPdo extends PDO {
    public function prepare(string $query, array $options = []): PDOStatement|false {
        return parent::prepare(api_sql_to_mysql($query), $options);
    }
    public function exec(string $statement): int|false {
        return parent::exec(api_sql_to_mysql($statement));
    }
    public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): PDOStatement|false {
        $query = api_sql_to_mysql($query);
        return $fetchMode === null ? parent::query($query) : parent::query($query, $fetchMode, ...$fetchModeArgs);
    }
}

function api_mysql_connect(): PDO {
    $name = (string) (getenv('ACADEMY_DB_NAME') ?: '');
    $user = (string) (getenv('ACADEMY_DB_USER') ?: '');
    if ($name === '' || $user === '') {
        throw new RuntimeException('MySQL driver selected but ACADEMY_DB_NAME / ACADEMY_DB_USER are not configured.');
    }
    $socket = (string) (getenv('ACADEMY_DB_SOCKET') ?: '');
    $dsn = $socket !== ''
        ? 'mysql:unix_socket=' . $socket . ';dbname=' . $name . ';charset=utf8mb4'
        : 'mysql:host=' . ((string) (getenv('ACADEMY_DB_HOST') ?: '127.0.0.1'))
            . ';port=' . ((string) (getenv('ACADEMY_DB_PORT') ?: '3306'))
            . ';dbname=' . $name . ';charset=utf8mb4';

    $pdo = new ApiMysqlPdo($dsn, $user, (string) (getenv('ACADEMY_DB_PASS') ?: ''), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_STATEMENT_CLASS => [ApiMysqlStatement::class],
        PDO::MYSQL_ATTR_FOUND_ROWS => true,   // rowCount() = matched rows, like SQLite
    ]);
    // `||` as string concatenation, strict-ish SQL, UTC timestamps stored as text by the app.
    $pdo->exec("SET SESSION sql_mode = CONCAT_WS(',', 'PIPES_AS_CONCAT', 'STRICT_TRANS_TABLES', 'NO_ZERO_DATE', 'NO_ENGINE_SUBSTITUTION')");
    $pdo->exec("SET SESSION time_zone = '+00:00'");

    api_mysql_install_schema($pdo);
    return $pdo;
}

function api_mysql_install_schema(PDO $pdo): void {
    $file = __DIR__ . DIRECTORY_SEPARATOR . 'schema.mysql.sql';
    $sql = @file_get_contents($file);
    if ($sql === false) throw new RuntimeException('schema.mysql.sql is missing.');
    if (!preg_match('/schema_version=(\d+)/', $sql, $m)) throw new RuntimeException('schema.mysql.sql has no version.');
    $wanted = (int) $m[1];

    $pdo->exec('CREATE TABLE IF NOT EXISTS api_schema_meta (k VARCHAR(64) NOT NULL PRIMARY KEY, v VARCHAR(64) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin');
    $cur = $pdo->query("SELECT v FROM api_schema_meta WHERE k = 'schema_version'")->fetchColumn();
    if ($cur !== false && (int) $cur >= $wanted) return;

    foreach (preg_split('/^-- @@\s*$/m', $sql) as $statement) {
        $statement = trim($statement);
        if ($statement === '' || str_starts_with($statement, '-- Generated')) {
            $statement = trim(preg_replace('/^--.*$/m', '', $statement));
            if ($statement === '') continue;
        }
        $pdo->exec($statement);
    }

    $pdo->prepare('REPLACE INTO api_schema_meta(k, v) VALUES(?, ?)')->execute(['schema_version', (string) $wanted]);

    // Optional first academy for a fresh install (coaching: name/code come from config).
    $seedName = trim((string) (getenv('ACADEMY_SEED_NAME') ?: ''));
    $seedCode = strtoupper(trim((string) (getenv('ACADEMY_SEED_CODE') ?: '')));
    if ($seedName !== '' && $seedCode !== '') {
        $pdo->prepare('INSERT IGNORE INTO academies(name, code, status, room_slug, created_at) VALUES(?,?,?,?,?)')
            ->execute([$seedName, $seedCode, 'pending', bin2hex(random_bytes(24)), gmdate('Y-m-d\TH:i:s\Z')]);
    }
}
