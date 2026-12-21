#!/usr/bin/env bash
# Runs tests/php/api_flow.py against the real PHP API on SQLite or MariaDB/MySQL.
# Usage: bash tests/php/run.sh sqlite|mysql   (mysql needs mariadb-server + php-mysql installed)
set -euo pipefail
DRIVER="${1:-sqlite}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
PORT="${PORT:-8199}"
cleanup() { [ -n "${SRV:-}" ] && kill "$SRV" 2>/dev/null || true; [ "$DRIVER" = mysql ] && mariadb --socket="$TMP/db.sock" -uroot -e shutdown 2>/dev/null || true; sleep 1; rm -rf "$TMP"; }
trap cleanup EXIT
export TADABBUR_ENTERPRISE_ENABLED=1 TADABBUR_ADMIN_BOOTSTRAP_KEY=testkey TADABBUR_AUDIT_SALT=test-salt TADABBUR_DATA_DIR="$TMP/data"
if [ "$DRIVER" = mysql ]; then
  mkdir -p "$TMP/mdb"
  mysql_install_db --user=root --datadir="$TMP/mdb" --auth-root-authentication-method=normal >/dev/null 2>&1
  (mariadbd --user=root --datadir="$TMP/mdb" --socket="$TMP/db.sock" --skip-networking --pid-file="$TMP/db.pid" >"$TMP/db.log" 2>&1 &)
  for _ in $(seq 1 60); do mariadb --socket="$TMP/db.sock" -uroot -e 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
  mariadb --socket="$TMP/db.sock" -uroot -e "CREATE DATABASE academy CHARACTER SET utf8mb4 COLLATE utf8mb4_bin; CREATE USER 'academy'@'localhost' IDENTIFIED BY 'pw'; GRANT ALL ON academy.* TO 'academy'@'localhost';"
  export ACADEMY_DB_DRIVER=mysql ACADEMY_DB_SOCKET="$TMP/db.sock" ACADEMY_DB_NAME=academy ACADEMY_DB_USER=academy ACADEMY_DB_PASS=pw
fi
(cd "$ROOT/public/api" && php -S 127.0.0.1:$PORT >"$TMP/php.log" 2>&1 &) ; SRV=$(pgrep -f "php -S 127.0.0.1:$PORT" | head -1)
for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$PORT/router.php?route=health" && break; sleep 0.25; done
python3 "$ROOT/tests/php/api_flow.py" "http://127.0.0.1:$PORT" | tee "$TMP/out.json" ; rc=${PIPESTATUS[0]}
cp "$TMP/out.json" "/tmp/api_flow_$DRIVER.json" 2>/dev/null || true
[ "$rc" != 0 ] && { echo "--- php log"; tail -15 "$TMP/php.log"; }
exit "$rc"
