#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
export TADABBUR_DATA_DIR="$TMP/private-data"
export TADABBUR_ENTERPRISE_ENABLED=1
export TADABBUR_AUDIT_SALT="cleanup-smoke-test-audit-salt"

cleanup() {
  rm -rf "$TMP"
}
trap cleanup EXIT

php -r '
require $argv[1] . "/public/api/lib.php";
$db = api_db();
$now = api_now();
$db->prepare(
  "INSERT INTO users(academy_id,email,display_name,password_hash,role,status,created_at,approved_at)
   VALUES(1,?,?,?,?,?,?,?)"
)->execute([
  "cleanup-test@example.invalid",
  "Cleanup Test",
  password_hash("not-a-real-login-password", PASSWORD_DEFAULT),
  "principal",
  "approved",
  $now,
  $now
]);
$userId = (int) $db->lastInsertId();

$cases = [
  ["expired-unbacked", "not_requested", true],
  ["expired-drive-verified", "verified", true],
  ["expired-pending", "pending", false],
  ["expired-failed", "failed", false],
  ["not-yet-expired", "not_requested", false],
];
$insert = $db->prepare(
  "INSERT INTO audio_files(id,academy_id,uploaded_by,relative_path,mime_type,size_bytes,created_at,expires_at,backup_status,drive_file_id,drive_verified_at)
   VALUES(?,1,?,?,?,?,?,?,?,?,?)"
);
foreach ($cases as [$id,$backup,$shouldExpire]) {
  $relative = "audio/1/$id.wav";
  $path = api_safe_audio_path($relative);
  if (!is_dir(dirname($path))) mkdir(dirname($path), 0700, true);
  file_put_contents($path, "test-audio-$id");
  $expires = $shouldExpire ? "2020-01-01T00:00:00Z" : gmdate("Y-m-d\TH:i:s\Z", time() + 86400);
  $insert->execute([
    $id, $userId, $relative, "audio/wav", filesize($path), $now, $expires,
    $backup, $backup === "verified" ? "drive-file-verified" : null,
    $backup === "verified" ? $now : null
  ]);
}

$permanent = api_data_dir() . "/permanent/quran-recitation.mp3";
if (!is_dir(dirname($permanent))) mkdir(dirname($permanent), 0700, true);
file_put_contents($permanent, "permanent-quran-audio");
' "$ROOT"

php "$ROOT/scripts/cleanup_academy_audio.php"

php -r '
require $argv[1] . "/public/api/lib.php";
$db = api_db();
$checks = [
  "expired-unbacked" => false,
  "expired-drive-verified" => false,
  "expired-pending" => true,
  "expired-failed" => true,
  "not-yet-expired" => true,
];
foreach ($checks as $id => $shouldExist) {
  $path = api_safe_audio_path("audio/1/$id.wav");
  if (is_file($path) !== $shouldExist) {
    fwrite(STDERR, "FAIL: unexpected file retention for $id\n");
    exit(1);
  }
}
$permanent = api_data_dir() . "/permanent/quran-recitation.mp3";
if (!is_file($permanent)) {
  fwrite(STDERR, "FAIL: permanent Quran audio was touched\n");
  exit(1);
}
$rows = $db->query("SELECT id, deleted_at FROM audio_files")->fetchAll();
foreach ($rows as $row) {
  $shouldBeDeleted = in_array($row["id"], ["expired-unbacked", "expired-drive-verified"], true);
  if (($row["deleted_at"] !== null) !== $shouldBeDeleted) {
    fwrite(STDERR, "FAIL: incorrect database cleanup state for " . $row["id"] . "\n");
    exit(1);
  }
}
echo "PASS: 48-hour expiry cleanup deletes expired local files, permits deletion only after verified Drive backup, defers pending/failed backups, and leaves unregistered permanent Quran audio untouched.\n";
' "$ROOT"
