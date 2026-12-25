#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORT=18765
BASE="http://127.0.0.1:$PORT"
export TADABBUR_DATA_DIR="$TMP/data"
export TADABBUR_ENTERPRISE_ENABLED="1"
export TADABBUR_ADMIN_BOOTSTRAP_KEY="ci-only-bootstrap-secret-2026"
export TADABBUR_AUDIT_SALT="ci-only-audit-salt"
export JITSI_WEBHOOK_SECRET="ci-only-jitsi-webhook-secret"

php -r 'require "vendor/autoload.php"; $keys=\Minishlink\WebPush\VAPID::createVapidKeys(); if(empty($keys["publicKey"])||empty($keys["privateKey"])) exit(1);' || { echo "FAIL: Web Push VAPID key generation"; exit 1; }

php -S "127.0.0.1:$PORT" -t "$ROOT/public" "$ROOT/public/api/router.php" >"$TMP/php-server.log" 2>&1 &
SERVER_PID=$!
cleanup() {
  kill "$SERVER_PID" >/dev/null 2>&1 || true
  wait "$SERVER_PID" 2>/dev/null || true
  if [[ "${KEEP_PHP_TEST_LOGS:-0}" == "1" ]]; then
    cat "$TMP/php-server.log"
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  cat "$TMP/php-server.log" >&2 || true
  exit 1
}

php "$ROOT/tests/php_user_contact_migration_smoke.php" "$ROOT" || fail "Legacy shared-Student-contact migration smoke test"

for _ in $(seq 1 40); do
  if curl -fsS "$BASE/api/health" >/dev/null 2>&1; then break; fi
  sleep 0.25
done
curl -fsS "$BASE/api/health" >/dev/null || fail "API health endpoint unavailable"

ADMIN_COOKIE="$TMP/admin.cookie"
PRINCIPAL_COOKIE="$TMP/principal.cookie"
USTAD_COOKIE="$TMP/ustad.cookie"
STUDENT_COOKIE="$TMP/student.cookie"

api_request() {
  local cookie="$1" method="$2" path="$3" csrf="$4" body="$5"
  touch "$cookie"
  local output="$TMP/response.json"
  if [[ -n "$body" ]]; then
    LAST_STATUS="$(curl -sS -o "$output" -w "%{http_code}" -b "$cookie" -c "$cookie" -X "$method" -H "X-CSRF-Token: $csrf" -H "Content-Type: application/json" --data "$body" "$BASE$path")"
  elif [[ -n "$csrf" ]]; then
    LAST_STATUS="$(curl -sS -o "$output" -w "%{http_code}" -b "$cookie" -c "$cookie" -X "$method" -H "X-CSRF-Token: $csrf" "$BASE$path")"
  else
    LAST_STATUS="$(curl -sS -o "$output" -w "%{http_code}" -b "$cookie" -c "$cookie" -X "$method" "$BASE$path")"
  fi
  LAST_BODY="$(cat "$output")"
}

api_request_file() {
  local cookie="$1" path="$2" csrf="$3" file="$4" roster_role="$5" academy_code="$6"
  touch "$cookie"
  local output="$TMP/upload-response.json"
  LAST_STATUS="$(curl -sS -o "$output" -w "%{http_code}" -b "$cookie" -c "$cookie" -X POST \
    -H "X-CSRF-Token: $csrf" \
    -F "file=@$file" -F "rosterRole=$roster_role" -F "academyCode=$academy_code" \
    "$BASE$path")"
  LAST_BODY="$(cat "$output")"
}

json_value() {
  local key="$1"
  php -r '
    $v = json_decode(stream_get_contents(STDIN), true);
    foreach (explode(".", $argv[1]) as $part) {
      if (is_array($v) && array_key_exists($part, $v)) $v = $v[$part];
      else { $v = null; break; }
    }
    if (is_scalar($v)) echo $v;
  ' "$key"
}

get_csrf() {
  local cookie="$1"
  api_request "$cookie" GET "/api/csrf" "" ""
  [[ "$LAST_STATUS" == "200" ]] || fail "CSRF token endpoint failed"
  printf '%s' "$LAST_BODY" | json_value csrfToken
}

expect_status() {
  local expected="$1" description="$2"
  [[ "$LAST_STATUS" == "$expected" ]] || fail "$description: expected HTTP $expected, got $LAST_STATUS; body=$LAST_BODY"
}

# No session may read private roster data.
api_request "$TMP/anonymous.cookie" GET "/api/students" "" ""
expect_status 401 "Unauthenticated roster request"

# Bootstrap enforces an 8-character minimum for Vartex Admin.
admin_csrf="$(get_csrf "$ADMIN_COOKIE")"
api_request "$ADMIN_COOKIE" POST "/api/admin/bootstrap" "$admin_csrf" \
  '{"bootstrapKey":"ci-only-bootstrap-secret-2026","email":"short-admin@vartex.test","displayName":"Vartex Admin","password":"Adm1234"}'
expect_status 422 "Reject 7-character Vartex Admin password"

# Bootstrap the first Vartex Admin using a server-only secret.
admin_csrf="$(get_csrf "$ADMIN_COOKIE")"
api_request "$ADMIN_COOKIE" POST "/api/admin/bootstrap" "$admin_csrf" \
  '{"bootstrapKey":"ci-only-bootstrap-secret-2026","email":"admin@vartex.test","displayName":"Vartex Admin","password":"Admin123"}'
expect_status 201 "Vartex Admin bootstrap"

admin_csrf="$(get_csrf "$ADMIN_COOKIE")"
api_request "$ADMIN_COOKIE" POST "/api/auth/login" "$admin_csrf" \
  '{"email":"admin@vartex.test","password":"Admin123"}'
expect_status 200 "Vartex Admin login"
admin_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# Reject passwords shorter than 6 characters for student/ustad/principal roles.
short_password_csrf="$(get_csrf "$TMP/short-password.cookie")"
api_request "$TMP/short-password.cookie" POST "/api/auth/register" "$short_password_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Short Password","email":"short-password@mdohs.test","password":"12345"}'
expect_status 422 "Reject 5-character student password"

# Student DOB is mandatory and must be a real, non-future calendar date.
missing_dob_csrf="$(get_csrf "$TMP/missing-dob.cookie")"
api_request "$TMP/missing-dob.cookie" POST "/api/auth/register" "$missing_dob_csrf" \
  '{"role":"student","academyCode":"MDOHS-2026","displayName":"Missing DOB","email":"missing-dob@mdohs.test","password":"Studnt1"}'
expect_status 422 "Reject Student registration without DOB"
future_dob_csrf="$(get_csrf "$TMP/future-dob.cookie")"
api_request "$TMP/future-dob.cookie" POST "/api/auth/register" "$future_dob_csrf" \
  '{"role":"student","dateOfBirth":"2999-01-01","academyCode":"MDOHS-2026","displayName":"Future DOB","email":"future-dob@mdohs.test","password":"Studnt1"}'
expect_status 422 "Reject future Student DOB"
invalid_dob_csrf="$(get_csrf "$TMP/invalid-dob.cookie")"
api_request "$TMP/invalid-dob.cookie" POST "/api/auth/register" "$invalid_dob_csrf" \
  '{"role":"student","dateOfBirth":"2015-02-30","academyCode":"MDOHS-2026","displayName":"Invalid DOB","email":"invalid-dob@mdohs.test","password":"Studnt1"}'
expect_status 422 "Reject invalid calendar DOB"

api_request "$ADMIN_COOKIE" GET "/api/admin/overview" "" ""
expect_status 200 "Vartex Admin global overview"

# MDOHS Principal registration must remain pending until Vartex Admin approves it.
principal_csrf="$(get_csrf "$PRINCIPAL_COOKIE")"
api_request "$PRINCIPAL_COOKIE" POST "/api/auth/register" "$principal_csrf" \
  '{"role":"principal","academyCode":"MDOHS-2026","displayName":"MDOHS Principal","email":"principal@mdohs.test","password":"Princ1"}'
expect_status 202 "Principal registration"
PRINCIPAL_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"

api_request "$PRINCIPAL_COOKIE" POST "/api/auth/login" "$principal_csrf" \
  '{"email":"principal@mdohs.test","password":"Princ1","academyCode":"MDOHS-2026"}'
expect_status 403 "Unapproved Principal login"

api_request "$ADMIN_COOKIE" GET "/api/approvals" "" ""
expect_status 200 "Vartex Admin approval queue"
PRINCIPAL_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if (($item["requested_role"] ?? "") === "principal") { echo $item["id"]; break; }
')"
[[ -n "$PRINCIPAL_APPROVAL_ID" ]] || fail "Principal approval request missing"
api_request "$ADMIN_COOKIE" POST "/api/approvals/$PRINCIPAL_APPROVAL_ID/decision" "$admin_csrf" \
  '{"decision":"approve","note":"CI approval test"}'
expect_status 200 "Vartex Admin approves Principal"

api_request "$PRINCIPAL_COOKIE" POST "/api/auth/login" "$principal_csrf" \
  '{"email":"principal@mdohs.test","password":"Princ1","academyCode":"MDOHS-2026"}'
expect_status 200 "Approved Principal login"
principal_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

api_request "$PRINCIPAL_COOKIE" GET "/api/storage/summary" "" ""
expect_status 200 "Principal storage summary"
api_request "$PRINCIPAL_COOKIE" GET "/api/academy/branding" "" ""
expect_status 200 "Principal reads Academy branding"
api_request "$PRINCIPAL_COOKIE" PATCH "/api/academy/branding" "$principal_csrf" \
  '{"name":"MDOHS Test Academy","brandColor":"#0F766E","logoUrl":"https://example.com/academy-logo.png"}'
expect_status 200 "Principal updates tenant branding"
api_request "$PRINCIPAL_COOKIE" GET "/api/auth/me" "" ""
expect_status 200 "Principal reads updated tenant branding"
BRANDING_COLOR="$(printf '%s' "$LAST_BODY" | json_value user.academy_brand_color)"
BRANDING_LOGO="$(printf '%s' "$LAST_BODY" | json_value user.academy_logo_url)"
[[ "$BRANDING_COLOR" == "#0F766E" && "$BRANDING_LOGO" == "https://example.com/academy-logo.png" ]] || fail "Tenant branding was not returned by authenticated session"
api_request "$PRINCIPAL_COOKIE" PATCH "/api/academy/branding" "$principal_csrf" \
  '{"name":"Invalid Logo","brandColor":"#0F766E","logoUrl":"http://example.com/logo.png"}'
expect_status 422 "Reject insecure HTTP Academy logo URL"
api_request "$PRINCIPAL_COOKIE" GET "/api/hifz/overview" "" ""
expect_status 200 "Principal Hifz overview"

# Phone-only Student registration is supported; neither contact field is rejected.
PHONE_STUDENT_COOKIE="$TMP/phone-student.cookie"
phone_student_csrf="$(get_csrf "$PHONE_STUDENT_COOKIE")"
api_request "$PHONE_STUDENT_COOKIE" POST "/api/auth/register" "$phone_student_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Phone Only Student","phone":"+8801712345678","password":"Phone1"}'
expect_status 202 "Phone-only Student registration"
PHONE_STUDENT_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"

SHARED_PHONE_COOKIE="$TMP/shared-phone-student.cookie"
shared_phone_csrf="$(get_csrf "$SHARED_PHONE_COOKIE")"
api_request "$SHARED_PHONE_COOKIE" POST "/api/auth/register" "$shared_phone_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Sibling With Shared Mobile","phone":"+8801712345678","password":"Sibling2"}'
expect_status 202 "Allow shared mobile across Student identities"

NO_CONTACT_COOKIE="$TMP/no-contact.cookie"
no_contact_csrf="$(get_csrf "$NO_CONTACT_COOKIE")"
api_request "$NO_CONTACT_COOKIE" POST "/api/auth/register" "$no_contact_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"No Contact Student","password":"NoCont1"}'
expect_status 422 "Reject registration without email or mobile"

# Ustad and Student registrations are pending until Principal approval.
api_request "$USTAD_COOKIE" GET "/api/auth/me" "" ""
expect_status 200 "Ustad refreshes authenticated CSRF context"
ustad_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"
[[ -n "$ustad_csrf" ]] || fail "Ustad CSRF token is empty"
api_request "$USTAD_COOKIE" POST "/api/auth/register" "$ustad_csrf" \
  '{"role":"ustad","academyCode":"MDOHS-2026","displayName":"Test Ustad","email":"ustad@mdohs.test","password":"Ustad1"}'
expect_status 202 "Ustad registration"
USTAD_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"

student_csrf="$(get_csrf "$STUDENT_COOKIE")"
api_request "$STUDENT_COOKIE" POST "/api/auth/register" "$student_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Test Student","email":"student@mdohs.test","password":"Studnt1"}'
expect_status 202 "Student registration"
STUDENT_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"

# Two different Student IDs may share a guardian email; Student login remains ID + contact.
SHARED_EMAIL_COOKIE="$TMP/shared-email-student.cookie"
shared_email_csrf="$(get_csrf "$SHARED_EMAIL_COOKIE")"
api_request "$SHARED_EMAIL_COOKIE" POST "/api/auth/register" "$shared_email_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Sibling With Shared Email","email":"student@mdohs.test","password":"Sibling1"}'
expect_status 202 "Allow shared email across Student identities"
SHARED_EMAIL_STUDENT_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"
[[ -n "$SHARED_EMAIL_STUDENT_ID" && "$SHARED_EMAIL_STUDENT_ID" != "$STUDENT_ID" ]] || fail "Shared-email Student identity was not created"

api_request "$PRINCIPAL_COOKIE" GET "/api/approvals" "" ""
expect_status 200 "Principal approval queue"
USTAD_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if (($item["requested_role"] ?? "") === "ustad") { echo $item["id"]; break; }
')"
STUDENT_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if (($item["requested_role"] ?? "") === "student" && ($item["user_id"] ?? 0) == (int)$argv[1]) { echo $item["id"]; break; }
' "$STUDENT_ID")"
PHONE_STUDENT_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if (($item["requested_role"] ?? "") === "student" && ($item["user_id"] ?? 0) == (int)$argv[1]) { echo $item["id"]; break; }
' "$PHONE_STUDENT_ID")"
[[ -n "$USTAD_APPROVAL_ID" && -n "$STUDENT_APPROVAL_ID" && -n "$PHONE_STUDENT_APPROVAL_ID" ]] || fail "Student/Ustad approval requests missing"

api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$USTAD_APPROVAL_ID/decision" "$principal_csrf" \
  '{"decision":"approve"}'
expect_status 200 "Principal approves Ustad"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$STUDENT_APPROVAL_ID/decision" "$principal_csrf" \
  '{"decision":"approve"}'
expect_status 422 "Student approval requires Primary Ustad assignment"
STUDENT_APPROVAL_BODY="$(printf '{"decision":"approve","ustadUserId":%s}' "$USTAD_ID")"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$STUDENT_APPROVAL_ID/decision" "$principal_csrf" "$STUDENT_APPROVAL_BODY"
expect_status 200 "Principal approves Student with Primary Ustad"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$PHONE_STUDENT_APPROVAL_ID/decision" "$principal_csrf" "$STUDENT_APPROVAL_BODY"

expect_status 200 "Principal approves phone-only Student with Primary Ustad"

# The assignment picker receives both account approval and Ustad profile status.
api_request "$PRINCIPAL_COOKIE" GET "/api/ustads" "" ""
expect_status 200 "Principal reads Ustad directory"
ASSIGNABLE_USTAD="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) {
    if ((int)($item["user_id"] ?? 0) === (int)$argv[1]) {
      echo (($item["status"] ?? "") === "active" && ($item["account_status"] ?? "") === "approved") ? "yes" : "no";
      exit;
    }
  }
  echo "missing";
' "$USTAD_ID")"
[[ "$ASSIGNABLE_USTAD" == "yes" ]] || fail "Approved active Ustad status was not exposed for assignment"
USTAD_DISPLAY_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if ((int)($item["user_id"] ?? 0) === (int)$argv[1]) { echo $item["ustad_id"] ?? ""; break; }
' "$USTAD_ID")"
[[ "$USTAD_DISPLAY_ID" == U-* ]] || fail "Generated Ustad ID was not exposed in the Ustad directory"

# Principal assigns Student IDs (Roll Nos); student login requires ID + registered contact.
api_request "$PRINCIPAL_COOKIE" PATCH "/api/students/$STUDENT_ID" "$principal_csrf" \
  "{\"roll\":\"M001\",\"level\":\"primary\",\"ustadUserId\":$USTAD_ID}"
expect_status 200 "Principal edits and assigns Student"
api_request "$PRINCIPAL_COOKIE" PATCH "/api/students/$PHONE_STUDENT_ID" "$principal_csrf" \
  '{"roll":"M002","level":"primary"}'
expect_status 200 "Principal assigns phone-only Student ID"

# Principal can create individual Student/Ustad accounts and receive one-time credentials.
api_request "$PRINCIPAL_COOKIE" POST "/api/accounts" "$principal_csrf" \
  '{"role":"ustad","displayName":"Directly Added Ustad","email":"direct.ustad@mdohs.test","specialty":"Quran"}'
expect_status 200 "Principal creates individual Ustad account"
DIRECT_USTAD_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"
DIRECT_USTAD_PASSWORD="$(printf '%s' "$LAST_BODY" | json_value temporaryPassword)"
[[ -n "$DIRECT_USTAD_ID" && ${#DIRECT_USTAD_PASSWORD} -eq 12 ]] || fail "Direct Ustad creation did not return one-time credentials"
api_request "$PRINCIPAL_COOKIE" GET "/api/approvals" "" ""
DIRECT_USTAD_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["user_id"]??0)===(int)$argv[1]){echo $item["id"];break;}' "$DIRECT_USTAD_ID")"
[[ -n "$DIRECT_USTAD_APPROVAL_ID" ]] || fail "Direct Ustad approval request missing"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$DIRECT_USTAD_APPROVAL_ID/decision" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves individually added Ustad"

api_request "$PRINCIPAL_COOKIE" POST "/api/accounts" "$principal_csrf" \
  '{"role":"student","displayName":"Directly Added Student","email":"direct.student@mdohs.test","studentId":"M-DIRECT","level":"primary"}'
expect_status 200 "Principal creates individual Student account"
DIRECT_STUDENT_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"
DIRECT_STUDENT_LOGIN_ID="$(printf '%s' "$LAST_BODY" | json_value loginId)"
[[ -n "$DIRECT_STUDENT_ID" && "$DIRECT_STUDENT_LOGIN_ID" == "M-DIRECT" ]] || fail "Direct Student creation did not return Student ID"
api_request "$PRINCIPAL_COOKIE" GET "/api/approvals" "" ""
DIRECT_STUDENT_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["user_id"]??0)===(int)$argv[1]){echo $item["id"];break;}' "$DIRECT_STUDENT_ID")"
[[ -n "$DIRECT_STUDENT_APPROVAL_ID" ]] || fail "Direct Student approval request missing"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$DIRECT_STUDENT_APPROVAL_ID/decision" "$principal_csrf" "{\"decision\":\"approve\",\"ustadUserId\":$USTAD_ID}"
expect_status 200 "Principal approves individually added Student"

# Student deactivation must only suspend login access, never write an invalid profile status.
api_request "$PRINCIPAL_COOKIE" PATCH "/api/students/$DIRECT_STUDENT_ID" "$principal_csrf" '{"status":"inactive"}'
expect_status 200 "Principal deactivates Student without database constraint error"
api_request "$PRINCIPAL_COOKIE" GET "/api/students" "" ""
DIRECT_STUDENT_STATUS="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["user_id"]??0)===(int)$argv[1]){echo ($item["account_status"]??"")."|".($item["status"]??"");break;}' "$DIRECT_STUDENT_ID")"
[[ "$DIRECT_STUDENT_STATUS" == "suspended|active" ]] || fail "Student deactivation changed profile state or did not suspend login"
api_request "$PRINCIPAL_COOKIE" PATCH "/api/students/$DIRECT_STUDENT_ID" "$principal_csrf" '{"status":"active"}'
expect_status 200 "Principal reactivates Student without losing profile"


api_request "$PHONE_STUDENT_COOKIE" POST "/api/auth/login" "$phone_student_csrf" \
  '{"studentId":"M002","identifier":"+8801712345678","password":"Phone1","academyCode":"MDOHS-2026"}'
expect_status 200 "Student ID plus shared mobile login"
phone_student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# Principal-approved contact changes may reuse an email already assigned to another Student.
api_request "$PHONE_STUDENT_COOKIE" POST "/api/contact-change-requests" "$phone_student_csrf" \
  '{"applicantType":"student","email":"student@mdohs.test","phone":""}'
expect_status 201 "Student requests an email shared with a sibling account"
SHARED_EMAIL_CHANGE_ID="$(printf '%s' "$LAST_BODY" | json_value requestId)"
api_request "$PRINCIPAL_COOKIE" POST "/api/contact-change-requests/$SHARED_EMAIL_CHANGE_ID" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves shared Student email"
api_request "$PHONE_STUDENT_COOKIE" POST "/api/auth/login" "$phone_student_csrf" \
  '{"studentId":"M002","identifier":"student@mdohs.test","password":"Phone1","academyCode":"MDOHS-2026"}'
expect_status 200 "Student ID plus shared email login"
phone_student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

api_request "$PRINCIPAL_COOKIE" GET "/api/students" "" ""
expect_status 200 "Principal roster access"
ASSIGNED_USTAD="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  echo $d["items"][0]["ustad_user_id"] ?? "";
')"
[[ "$ASSIGNED_USTAD" == "$USTAD_ID" ]] || fail "Student-to-Ustad assignment was not persisted"

# Ustad sees assigned Students only; Student cannot access approvals or edit roster.
api_request "$USTAD_COOKIE" POST "/api/auth/login" "$ustad_csrf" \
  '{"email":"ustad@mdohs.test","password":"Ustad1","academyCode":"MDOHS-2026"}'
expect_status 200 "Approved Ustad login"
ustad_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# Hifz batch live-room state is tenant-scoped and controlled only by the assigned Ustad.
api_request "$USTAD_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID" "$ustad_csrf" '{"isLive":true}'
expect_status 200 "Ustad starts own Hifz live room"
api_request "$USTAD_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID/heartbeat" "$ustad_csrf" '{}'
expect_status 200 "Ustad sends Hifz live-room heartbeat"
api_request "$USTAD_COOKIE" GET "/api/hifz/live-rooms" "" ""
expect_status 200 "Ustad reads own Hifz live-room status"
USTAD_ROOM_ID="$(printf '%s' "$LAST_BODY" | json_value items.0.ustad_user_id)"
USTAD_ROOM_LIVE="$(printf '%s' "$LAST_BODY" | json_value items.0.is_live)"
[[ "$USTAD_ROOM_ID" == "$USTAD_ID" && "$USTAD_ROOM_LIVE" == "1" ]] || fail "Ustad live-room status was not persisted or was not scoped to own room"
api_request "$USTAD_COOKIE" POST "/api/hifz/live-rooms/$((USTAD_ID + 999999))" "$ustad_csrf" '{"isLive":true}'
expect_status 403 "Ustad cannot start another Ustad live room"
api_request "$PRINCIPAL_COOKIE" GET "/api/hifz/live-rooms" "" ""
expect_status 200 "Principal reads Academy Hifz live-room statuses"
PRINCIPAL_ROOM_LIVE="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["ustad_user_id"]??0)===(int)$argv[1]){echo !empty($item["is_live"])?"1":"0";break;}' "$USTAD_ID")"
[[ "$PRINCIPAL_ROOM_LIVE" == "1" ]] || fail "Principal did not see the active Ustad Hifz room"

# A stale Ustad heartbeat must mark the batch room offline.
php -r '
  $db=new PDO("sqlite:".getenv("TADABBUR_DATA_DIR")."/academy.sqlite");
  $stmt=$db->prepare("UPDATE hifz_live_rooms SET last_heartbeat=? WHERE ustad_user_id=?");
  $stmt->execute([gmdate("Y-m-d\\TH:i:s\\Z",time()-181),(int)$argv[1]]);
  if ($stmt->rowCount() !== 1) { fwrite(STDERR, "Could not age the Hifz room heartbeat\\n"); exit(1); }
' "$USTAD_ID"
api_request "$PRINCIPAL_COOKIE" GET "/api/hifz/live-rooms" "" ""
expect_status 200 "Principal refreshes stale Hifz live-room status"
STALE_ROOM_DATA="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["ustad_user_id"]??0)===(int)$argv[1]){echo (int)$item["ustad_user_id"]."|".(!empty($item["is_live"])?"1":"0");break;}' "$USTAD_ID")"
STALE_ROOM_ID="${STALE_ROOM_DATA%%|*}"
STALE_ROOM_LIVE="${STALE_ROOM_DATA#*|}"
[[ "$STALE_ROOM_ID" == "$USTAD_ID" && "$STALE_ROOM_LIVE" != "1" ]] || fail "Stale Hifz room heartbeat was not expired"
api_request "$USTAD_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID" "$ustad_csrf" '{"isLive":true}'
expect_status 200 "Ustad restarts Hifz live room after stale heartbeat"
api_request "$USTAD_COOKIE" GET "/api/students" "" ""
expect_status 200 "Ustad assigned roster access"

api_request "$STUDENT_COOKIE" POST "/api/auth/login" "$student_csrf" \
  '{"studentId":"M001","identifier":"student@mdohs.test","password":"Studnt1","academyCode":"MDOHS-2026"}'
expect_status 200 "Approved Student login"
student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

api_request "$STUDENT_COOKIE" GET "/api/hifz/live-rooms" "" ""
expect_status 200 "Student reads only assigned Ustad Hifz room"
STUDENT_ROOM_DATA="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["ustad_user_id"]??0)===(int)$argv[1]){echo (int)$item["ustad_user_id"]."|".(!empty($item["is_live"])?"1":"0");break;}' "$USTAD_ID")"
STUDENT_ROOM_ID="${STUDENT_ROOM_DATA%%|*}"
STUDENT_ROOM_LIVE="${STUDENT_ROOM_DATA#*|}"
[[ "$STUDENT_ROOM_ID" == "$USTAD_ID" && "$STUDENT_ROOM_LIVE" == "1" ]] || fail "Student did not receive the assigned Ustad live-room status"

# The authenticated Student session supplies identity for Hifz room presence.
api_request "$STUDENT_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID/presence/join" "$student_csrf" '{}'
expect_status 200 "Student joins assigned Hifz room"
HIFZ_ATTENDANCE_ID="$(printf '%s' "$LAST_BODY" | json_value attendanceId)"
[[ -n "$HIFZ_ATTENDANCE_ID" ]] || fail "Hifz room presence record was not created"
api_request "$STUDENT_COOKIE" POST "/api/hifz/live-rooms/$((USTAD_ID + 999999))/presence/join" "$student_csrf" '{}'
expect_status 403 "Student cannot join another Ustad Hifz room"
api_request "$STUDENT_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID/presence/heartbeat" "$student_csrf" '{}'
expect_status 200 "Student sends Hifz room presence heartbeat"
api_request "$STUDENT_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID/presence/leave" "$student_csrf" '{}'
expect_status 200 "Student leaves Hifz room"
api_request "$PRINCIPAL_COOKIE" GET "/api/live/attendance" "" ""
expect_status 200 "Principal sees Hifz presence in Attendance Register"
HIFZ_REGISTER="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $row) if(($row["record_type"]??"")==="hifz_live"){echo json_encode($row);break;}')"
HIFZ_REGISTER_ID="$(printf '%s' "$HIFZ_REGISTER" | json_value id)"
HIFZ_REGISTER_STUDENT="$(printf '%s' "$HIFZ_REGISTER" | json_value student_user_id)"
HIFZ_REGISTER_NAME="$(printf '%s' "$HIFZ_REGISTER" | json_value student_name)"
HIFZ_REGISTER_LEFT="$(printf '%s' "$HIFZ_REGISTER" | json_value left_at)"
[[ "$HIFZ_REGISTER_ID" == "$HIFZ_ATTENDANCE_ID" && "$HIFZ_REGISTER_STUDENT" == "$STUDENT_ID" && -n "$HIFZ_REGISTER_NAME" && -n "$HIFZ_REGISTER_LEFT" ]] || fail "Hifz Attendance Register did not persist authenticated identity and leave time"
api_request "$USTAD_COOKIE" PATCH "/api/hifz/live-attendance/$HIFZ_ATTENDANCE_ID" "$ustad_csrf" '{"decision":"verify","note":"Hifz room presence checked"}'
expect_status 200 "Assigned Ustad verifies Hifz room presence"
api_request "$PRINCIPAL_COOKIE" GET "/api/live/attendance" "" ""
expect_status 200 "Principal refreshes Hifz Attendance Register"
HIFZ_VERIFIED="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $row) if(($row["record_type"]??"")==="hifz_live" && (int)($row["id"]??0)===(int)$argv[1]){echo $row["status"]??"";break;}' "$HIFZ_ATTENDANCE_ID")"
[[ "$HIFZ_VERIFIED" == "verified" ]] || fail "Hifz room attendance verification was not persisted"

# Missing Student heartbeats must close stale presence at the last confirmed time.
api_request "$STUDENT_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID/presence/join" "$student_csrf" '{}'
expect_status 200 "Student reconnects to Hifz room for stale-presence test"
HIFZ_STALE_ATTENDANCE_ID="$(printf '%s' "$LAST_BODY" | json_value attendanceId)"
php -r '
  $db=new PDO("sqlite:".getenv("TADABBUR_DATA_DIR")."/academy.sqlite");
  $joined=gmdate("Y-m-d\\TH:i:s\\Z",time()-300);
  $seen=gmdate("Y-m-d\\TH:i:s\\Z",time()-120);
  $db->prepare("UPDATE hifz_live_attendance SET joined_at=?,last_seen_at=? WHERE id=?")->execute([$joined,$seen,(int)$argv[1]]);
' "$HIFZ_STALE_ATTENDANCE_ID"
api_request "$PRINCIPAL_COOKIE" GET "/api/live/attendance" "" ""
expect_status 200 "Attendance Register closes stale Hifz presence"
HIFZ_STALE_LEFT="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $row) if(($row["record_type"]??"")==="hifz_live" && (int)($row["id"]??0)===(int)$argv[1]){echo $row["left_at"]??"";break;}' "$HIFZ_STALE_ATTENDANCE_ID")"
[[ -n "$HIFZ_STALE_LEFT" ]] || fail "Stale Hifz presence was not automatically closed"

api_request "$STUDENT_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID" "$student_csrf" '{"isLive":false}'
expect_status 403 "Student cannot change Ustad live-room state"
api_request "$USTAD_COOKIE" POST "/api/hifz/live-rooms/$USTAD_ID" "$ustad_csrf" '{"isLive":false}'
expect_status 200 "Ustad stops own Hifz live room"
api_request "$STUDENT_COOKIE" GET "/api/approvals" "" ""
expect_status 403 "Student cannot access approval queue"
api_request "$STUDENT_COOKIE" GET "/api/academy/branding" "" ""
expect_status 200 "Student reads own Academy branding"
api_request "$STUDENT_COOKIE" PATCH "/api/academy/branding" "$student_csrf" \
  '{"name":"Unauthorized Change","brandColor":"#FF0000","logoUrl":""}'
expect_status 403 "Student cannot change Academy branding"
api_request "$STUDENT_COOKIE" PATCH "/api/students/$STUDENT_ID" "$student_csrf" \
  '{"displayName":"Attempted Escalation","role":"principal"}'
expect_status 403 "Student cannot escalate role or edit roster"

# Push configuration is authenticated and arbitrary subscription endpoints are rejected (SSRF protection).
api_request "$STUDENT_COOKIE" GET "/api/push/public-key" "" ""
expect_status 200 "Authenticated VAPID public key endpoint"
api_request "$STUDENT_COOKIE" POST "/api/push/subscriptions" "$student_csrf" \
  '{"subscription":{"endpoint":"https://127.0.0.1/internal","keys":{"p256dh":"not-a-real-key","auth":"not-a-real-secret"}}}'
expect_status 422 "Reject private-network Web Push endpoint"

# Academy notifications are persistent, recipient-scoped and markable as read.
NOTIFY_BODY="$(php -r 'echo json_encode(["recipientUserId"=>(int)$argv[1],"title"=>"Study reminder","body"=>"Please complete today assigned lesson."]);' "$STUDENT_ID")"
api_request "$PRINCIPAL_COOKIE" POST "/api/notifications" "$principal_csrf" "$NOTIFY_BODY"
expect_status 201 "Principal sends student notification"
NOTIFICATION_ID="$(printf '%s' "$LAST_BODY" | json_value notificationId)"
api_request "$STUDENT_COOKIE" GET "/api/notifications" "" ""
expect_status 200 "Student reads own notification inbox"
FOUND_NOTIFICATION="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["items"][0]["id"] ?? "";')"
[[ "$FOUND_NOTIFICATION" == "$NOTIFICATION_ID" ]] || fail "Notification was not delivered to the correct student inbox"
api_request "$STUDENT_COOKIE" PATCH "/api/notifications/$NOTIFICATION_ID" "$student_csrf" '{"action":"read"}'
expect_status 200 "Student marks notification as read"
NOTIFY_BODY="$(php -r 'echo json_encode(["recipientUserId"=>(int)$argv[1],"title"=>"Ustad reminder","body"=>"Please revise the assigned ayat."]);' "$STUDENT_ID")"
api_request "$USTAD_COOKIE" POST "/api/notifications" "$ustad_csrf" "$NOTIFY_BODY"
expect_status 201 "Assigned Ustad sends reminder"
api_request "$STUDENT_COOKIE" GET "/api/hifz/progress" "" ""
expect_status 200 "Student reads own Hifz progress"
PROGRESS_STUDENT="$(printf '%s' "$LAST_BODY" | json_value student.id)"
[[ "$PROGRESS_STUDENT" == "$STUDENT_ID" ]] || fail "Progress endpoint returned the wrong student"

# Private room metadata and audit history are server-generated.
api_request "$PRINCIPAL_COOKIE" GET "/api/room" "" ""
expect_status 200 "Principal Jitsi room access"
ROOM_MODE="$(printf '%s' "$LAST_BODY" | json_value accessMode)"
[[ "$ROOM_MODE" == "unguessable-room-name" || "$ROOM_MODE" == "jitsi-jwt" ]] || fail "Unexpected room security mode"

api_request "$PRINCIPAL_COOKIE" GET "/api/audit-logs" "" ""
expect_status 200 "Principal audit log access"

# Ustad creates persistent New Sabaq, Sabqi and Amukhta assignments for the assigned Student.
for lesson_type in new_sabaq sabqi amukhta; do
  api_request "$USTAD_COOKIE" POST "/api/hifz/lessons" "$ustad_csrf" \
    "{\"studentUserId\":$STUDENT_ID,\"lessonType\":\"$lesson_type\",\"surahId\":2,\"fromAyah\":1,\"toAyah\":5,\"dueDate\":\"2026-12-13\"}"
  expect_status 201 "Ustad creates $lesson_type lesson"
done
api_request "$USTAD_COOKIE" GET "/api/hifz/lessons?studentUserId=$STUDENT_ID" "" ""
expect_status 200 "Ustad reads assigned Hifz lessons"
LESSON_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["items"][0]["id"] ?? "";')"
[[ -n "$LESSON_ID" ]] || fail "Hifz lesson records were not persisted"

# Student submits a recitation record; Ustad reviews it with word/ayah-level marks.
RECITATION_BODY="$(php -r 'echo json_encode(["lessonId"=>(int)$argv[1],"transcript"=>"CI recitation submission","studentNote"=>"Test submission","peekCount"=>3,"hiddenMushafUsed"=>true,"hidePercentUsed"=>50,"durationSec"=>74,"fileSizeKb"=>164,"audioSourceType"=>"recorded"]);' "$LESSON_ID")"
api_request "$STUDENT_COOKIE" POST "/api/hifz/recitations" "$student_csrf" "$RECITATION_BODY"
expect_status 201 "Student submits Hifz recitation"
api_request "$STUDENT_COOKIE" GET "/api/hifz/recitations" "" ""
expect_status 200 "Student reads own recitation history"
RECITATION_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["items"][0]["id"] ?? "";')"
[[ -n "$RECITATION_ID" ]] || fail "Recitation submission was not persisted"
RECITATION_TELEMETRY="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  $r=$d["items"][0] ?? [];
  echo implode("|",[(int)($r["peek_count"]??-1),(int)($r["hidden_mushaf_used"]??-1),(int)($r["hide_percent_used"]??-1),(int)($r["duration_sec"]??-1),(int)($r["file_size_kb"]??-1),($r["audio_source_type"]??"")]);
')"
[[ "$RECITATION_TELEMETRY" == "3|1|50|74|164|recorded" ]] || fail "Masking and peek telemetry was not persisted: $RECITATION_TELEMETRY"
api_request "$STUDENT_COOKIE" POST "/api/hifz/recitations/$RECITATION_ID/listened" "$student_csrf" '{}'
expect_status 403 "Student cannot mark Ustad listening status"
api_request "$USTAD_COOKIE" POST "/api/hifz/recitations/$RECITATION_ID/listened" "$ustad_csrf" '{}'
expect_status 200 "Assigned Ustad marks completed audio listening"
LISTENED_AT="$(printf '%s' "$LAST_BODY" | json_value listenedAt)"
[[ -n "$LISTENED_AT" ]] || fail "Ustad listened timestamp was not returned"
api_request "$USTAD_COOKIE" POST "/api/hifz/recitations/$RECITATION_ID/listened" "$ustad_csrf" '{}'
expect_status 200 "Repeated listening completion is idempotent"
api_request "$USTAD_COOKIE" GET "/api/hifz/recitations" "" ""
expect_status 200 "Ustad reads listened timestamp"
PERSISTED_LISTENED_AT="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["items"][0]["listened_at"] ?? "";')"
[[ -n "$PERSISTED_LISTENED_AT" ]] || fail "Ustad listened timestamp was not persisted"
api_request "$USTAD_COOKIE" PATCH "/api/hifz/recitations/$RECITATION_ID" "$ustad_csrf" \
  '{"status":"needs_revision","score":85,"reviewNote":"Correct the marked word","marks":[{"category":"tajwid","ayahNumber":2,"wordPosition":3,"note":"Review madd length"}]}'
expect_status 200 "Ustad reviews recitation with word mark"
api_request "$STUDENT_COOKIE" GET "/api/hifz/recitations" "" ""
expect_status 200 "Student reads Ustad review"
REVIEW_STATUS="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["items"][0]["status"] ?? "";')"
[[ "$REVIEW_STATUS" == "needs_revision" ]] || fail "Recitation review status was not persisted"

# Demo live-pass completion records the reviewed pass and assigns the next Sabaq.
LIVE_PASS_BODY="$(php -r 'echo json_encode(["studentUserId"=>(int)$argv[1],"score"=>92,"note"=>"Live pass completed","nextSurahId"=>3,"nextFromAyah"=>1,"nextToAyah"=>10]);' "$STUDENT_ID")"
api_request "$USTAD_COOKIE" POST "/api/hifz/live-pass" "$ustad_csrf" "$LIVE_PASS_BODY"
expect_status 201 "Ustad completes live pass and creates next lesson"
api_request "$USTAD_COOKIE" GET "/api/hifz/lessons?studentUserId=$STUDENT_ID" "" ""
expect_status 200 "Ustad reads next live-pass lesson"
NEXT_LESSON="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo (($d["items"][0]["lesson_type"]??"")==="new_sabaq" && (int)($d["items"][0]["surah_id"]??0)===3 && ($d["items"][0]["status"]??"")==="active")?"ok":"";')"
[[ "$NEXT_LESSON" == "ok" ]] || fail "Live pass did not assign the next Sabaq"

# Live audio schedule and unified WhatsApp attendance register.
api_request "$PRINCIPAL_COOKIE" PATCH "/api/live/settings" "$principal_csrf" \
  '{"latitude":23.8103,"longitude":90.4125,"timezone":"Asia/Dhaka","prayerMethod":1,"whatsappGroupUrl":"https://chat.whatsapp.com/ExampleInvite","attendanceOpenMinutes":60,"minimumAttendanceMinutes":15}'
expect_status 200 "Principal configures live class settings"

# Seed deterministic prayer-time cache rows so this smoke test does not depend on an external prayer-time API.
php -r '
  $db = new PDO("sqlite:" . getenv("TADABBUR_DATA_DIR") . "/academy.sqlite");
  $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  $tz = new DateTimeZone("Asia/Dhaka");
  $today = new DateTimeImmutable("today", $tz);
  $now = new DateTimeImmutable("now", $tz);
  $fajr = $now->modify("-100 minutes")->setTimezone(new DateTimeZone("UTC"))->format("Y-m-d\\TH:i:s\\Z");
  $maghrib = $now->modify("+60 minutes")->setTimezone(new DateTimeZone("UTC"))->format("Y-m-d\\TH:i:s\\Z");
  $stmt = $db->prepare("INSERT OR REPLACE INTO academy_prayer_cache(academy_id,prayer_date,fajr_at,maghrib_at,fetched_at) VALUES(1,?,?,?,?)");
  for ($i=0; $i<=7; $i++) {
    $date = $today->modify("+$i days")->format("Y-m-d");
    $stmt->execute([$date,$fajr,$maghrib,gmdate("Y-m-d\\TH:i:s\\Z")]);
  }
'
php "$ROOT/scripts/generate_live_classes.php" >/dev/null || fail "cPanel daily live-class cron generator failed"
api_request "$PRINCIPAL_COOKIE" GET "/api/live/sessions" "" ""
expect_status 200 "Prayer-based live sessions generated"
LIVE_FAJR_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $s) if(($s["session_type"]??"")==="fajr") {echo $s["id"];break;}')"
[[ -n "$LIVE_FAJR_ID" ]] || fail "Fajr live session was not generated"

# Principal and Ustad can start additional live classes immediately, independent of Fajr/Maghrib.
api_request "$PRINCIPAL_COOKIE" POST "/api/live/sessions/start" "$principal_csrf" \
  "{\"title\":\"Principal Extra Class\",\"durationMinutes\":45,\"ustadUserId\":$USTAD_ID}"
expect_status 201 "Principal starts an on-demand live class outside preset times"
PRINCIPAL_ADHOC_ID="$(printf '%s' "$LAST_BODY" | json_value session.id)"
[[ -n "$PRINCIPAL_ADHOC_ID" ]] || fail "Principal on-demand live class ID missing"
PRINCIPAL_ADHOC_TYPE="$(printf '%s' "$LAST_BODY" | json_value session.session_type)"
PRINCIPAL_ADHOC_STATUS="$(printf '%s' "$LAST_BODY" | json_value session.status)"
[[ "$PRINCIPAL_ADHOC_TYPE" == "adhoc" && "$PRINCIPAL_ADHOC_STATUS" == "live" ]] || fail "Principal on-demand class was not immediately live"

api_request "$USTAD_COOKIE" POST "/api/live/sessions/start" "$ustad_csrf" \
  '{"title":"Ustad Extra Class","durationMinutes":60}'
expect_status 201 "Ustad starts an on-demand live class at any time"
USTAD_ADHOC_ID="$(printf '%s' "$LAST_BODY" | json_value session.id)"
USTAD_ADHOC_OWNER="$(printf '%s' "$LAST_BODY" | json_value session.ustad_user_id)"
[[ -n "$USTAD_ADHOC_ID" && "$USTAD_ADHOC_OWNER" == "$USTAD_ID" ]] || fail "Ustad on-demand class was not assigned to its creator"

api_request "$STUDENT_COOKIE" POST "/api/live/sessions/start" "$student_csrf" '{"title":"Not allowed"}'
expect_status 403 "Student cannot create an on-demand live class"
api_request "$STUDENT_COOKIE" POST "/api/live/sessions/whatsapp-checkin?sessionId=$PRINCIPAL_ADHOC_ID" "$student_csrf" '{}'
expect_status 201 "Student can check in to a newly started on-demand class"
ADHOC_ATTENDANCE_ID="$(printf '%s' "$LAST_BODY" | json_value attendanceId)"
api_request "$USTAD_COOKIE" PATCH "/api/live/attendance/$ADHOC_ATTENDANCE_ID" "$ustad_csrf" '{"decision":"verify","note":"On-demand class attendance verified"}'
expect_status 200 "Assigned Ustad verifies on-demand class attendance"

api_request "$STUDENT_COOKIE" POST "/api/live/sessions/whatsapp-checkin?sessionId=$LIVE_FAJR_ID" "$student_csrf" '{}'
expect_status 201 "Student WhatsApp attendance self-report"
LIVE_ATTENDANCE_ID="$(printf '%s' "$LAST_BODY" | json_value attendanceId)"
[[ -n "$LIVE_ATTENDANCE_ID" ]] || fail "WhatsApp attendance report was not created"
LIVE_ATTENDANCE_STATUS="$(printf '%s' "$LAST_BODY" | json_value status)"
[[ "$LIVE_ATTENDANCE_STATUS" == "pending" ]] || fail "WhatsApp attendance should await Ustad verification"

api_request "$USTAD_COOKIE" PATCH "/api/live/attendance/$LIVE_ATTENDANCE_ID" "$ustad_csrf" '{"decision":"verify","note":"Confirmed in WhatsApp Group Call"}'
expect_status 200 "Ustad verifies WhatsApp attendance"
api_request "$PRINCIPAL_COOKIE" GET "/api/live/attendance?sessionId=$LIVE_FAJR_ID" "" ""
expect_status 200 "Principal reads central attendance register"
LIVE_VERIFIED="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $a) if(($a["record_type"]??"")==="live_session" && ($a["source"]??"")==="whatsapp" && (int)($a["id"]??0)===(int)$argv[1]) {echo $a["status"]??"";break;}' "$LIVE_ATTENDANCE_ID")"
[[ "$LIVE_VERIFIED" == "verified" ]] || fail "Verified WhatsApp attendance was not persisted"

# A signed Jitsi server webhook, not a browser event, verifies actual attendance.
api_request "$PRINCIPAL_COOKIE" GET "/api/live/sessions" "" ""
expect_status 200 "Fetch session room for trusted Jitsi webhook"
LIVE_SESSION_META="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $s) if(($s["id"]??0)===(int)$argv[1]) {echo json_encode(["room"=>$s["room_name"],"start"=>$s["starts_at"]]);break;}' "$LIVE_FAJR_ID")"
LIVE_ROOM_NAME="$(printf '%s' "$LIVE_SESSION_META" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["room"]??"";')"
LIVE_SESSION_START="$(printf '%s' "$LIVE_SESSION_META" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo $d["start"]??"";')"
[[ -n "$LIVE_ROOM_NAME" && -n "$LIVE_SESSION_START" ]] || fail "Live Jitsi room metadata missing"
make_webhook_body() {
  local event_id="$1" event_type="$2" offset="$3"
  php -r '
    $start=new DateTimeImmutable($argv[3],new DateTimeZone("UTC"));
    $at=$start->modify($argv[4]." minutes");
    echo json_encode(["eventId"=>$argv[1],"eventType"=>$argv[2],"roomName"=>$argv[5],"userId"=>(int)$argv[6],"eventAt"=>$at->format("Y-m-d\\TH:i:s\\Z")],JSON_UNESCAPED_SLASHES);
  ' "$event_id" "$event_type" "$LIVE_SESSION_START" "$offset" "$LIVE_ROOM_NAME" "$STUDENT_ID"
}
send_jitsi_webhook() {
  local payload="$1"
  local signature
  signature="$(printf '%s' "$payload" | php -r 'echo hash_hmac("sha256",stream_get_contents(STDIN),getenv("JITSI_WEBHOOK_SECRET"));')"
  LAST_STATUS="$(curl -sS -o "$TMP/response.json" -w "%{http_code}" -H "Content-Type: application/json" -H "X-Jitsi-Signature: $signature" --data-binary "$payload" "$BASE/api/webhooks/jitsi")"
  LAST_BODY="$(cat "$TMP/response.json")"
}
JOIN_PAYLOAD="$(make_webhook_body ci-jitsi-join-001 participant_joined 5)"
send_jitsi_webhook "$JOIN_PAYLOAD"
expect_status 200 "Signed Jitsi server join webhook"
JOIN_ATTENDANCE_ID="$(printf '%s' "$LAST_BODY" | json_value attendanceId)"
LEAVE_PAYLOAD="$(make_webhook_body ci-jitsi-leave-001 participant_left 25)"
send_jitsi_webhook "$LEAVE_PAYLOAD"
expect_status 200 "Signed Jitsi server leave webhook"
send_jitsi_webhook "$LEAVE_PAYLOAD"
expect_status 200 "Duplicate Jitsi webhook is idempotent"
DUPLICATE_FLAG="$(printf '%s' "$LAST_BODY" | json_value duplicate)"
[[ "$DUPLICATE_FLAG" == "1" || "$DUPLICATE_FLAG" == "true" ]] || fail "Duplicate webhook was not recognized"
api_request "$PRINCIPAL_COOKIE" GET "/api/live/attendance?sessionId=$LIVE_FAJR_ID" "" ""
expect_status 200 "Principal reads trusted central attendance register"
HIFZ_SESSION_ROWS="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo count(array_filter($d["items"]??[], static fn($a)=>($a["record_type"]??"")==="hifz_live"));')"
[[ "$HIFZ_SESSION_ROWS" == "0" ]] || fail "Session-specific attendance query included unrelated Hifz room presence"
JITSI_STATUS="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $a) if(($a["record_type"]??"")==="live_session" && ($a["source"]??"")==="jitsi" && (int)($a["id"]??0)===(int)$argv[1]) {echo $a["status"]??"";break;}' "$JOIN_ATTENDANCE_ID")"
JITSI_DURATION="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $a) if(($a["record_type"]??"")==="live_session" && ($a["source"]??"")==="jitsi" && (int)($a["id"]??0)===(int)$argv[1]) {echo $a["duration_seconds"]??"";break;}' "$JOIN_ATTENDANCE_ID")"
[[ "$JITSI_STATUS" == "verified" && "$JITSI_DURATION" -ge 1200 ]] || fail "Trusted Jitsi webhook did not verify 20-minute attendance"

# Guardian applies through the Student login; pending requests do not activate contacts.
api_request "$STUDENT_COOKIE" POST "/api/contact-change-requests" "$student_csrf" \
  '{"applicantType":"guardian","applicantName":"Test Guardian","email":"","phone":"+8801812345678"}'
expect_status 201 "Guardian submits contact change through Student login"
CONTACT_REQUEST_ID="$(printf '%s' "$LAST_BODY" | json_value requestId)"
api_request "$PRINCIPAL_COOKIE" GET "/api/contact-change-requests" "" ""
expect_status 200 "Principal sees academy contact-change queue"
GUARDIAN_REQUEST="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $r) if(($r["id"]??0)==(int)$argv[1]) {echo $r["applicant_type"]."|".$r["applicant_name"]."|".$r["requested_email"]."|".$r["requested_phone"];break;}' "$CONTACT_REQUEST_ID")"
[[ "$GUARDIAN_REQUEST" == "guardian|Test Guardian|student@mdohs.test|+8801812345678" ]] || fail "Guardian request did not preserve identity and unchanged email"
# An Ustad cannot approve contact changes; the new mobile is not active while pending.
api_request "$USTAD_COOKIE" POST "/api/contact-change-requests/$CONTACT_REQUEST_ID" "$ustad_csrf" '{"decision":"approve"}'
expect_status 403 "Ustad cannot approve contact change"
PENDING_LOGIN_COOKIE="$TMP/pending-contact.cookie"
pending_login_csrf="$(get_csrf "$PENDING_LOGIN_COOKIE")"
api_request "$PENDING_LOGIN_COOKIE" POST "/api/auth/login" "$pending_login_csrf" \
  '{"studentId":"M001","identifier":"+8801812345678","password":"Studnt1","academyCode":"MDOHS-2026"}'
expect_status 401 "Pending Guardian mobile cannot log in"
api_request "$PRINCIPAL_COOKIE" POST "/api/contact-change-requests/$CONTACT_REQUEST_ID" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves and activates Guardian contact change"
GUARDIAN_PROFILE="$(php -r '$db=new PDO("sqlite:".getenv("TADABBUR_DATA_DIR")."/academy.sqlite");$q=$db->prepare("SELECT guardian_name,guardian_phone FROM student_profiles WHERE user_id=?");$q->execute([(int)$argv[1]]);$r=$q->fetch(PDO::FETCH_ASSOC);echo ($r["guardian_name"]??"")."|".($r["guardian_phone"]??"");' "$STUDENT_ID")"
[[ "$GUARDIAN_PROFILE" == "Test Guardian|+8801812345678" ]] || fail "Approved Guardian identity/contact was not persisted to student profile"
api_request "$STUDENT_COOKIE" POST "/api/auth/login" "$student_csrf" \
  '{"studentId":"M001","identifier":"+8801812345678","password":"Studnt1","academyCode":"MDOHS-2026"}'
expect_status 200 "Student logs in with Principal-approved Guardian mobile"
student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# Student may request an email change; the old email remains valid until Principal approval.
api_request "$STUDENT_COOKIE" POST "/api/contact-change-requests" "$student_csrf" \
  '{"applicantType":"student","email":"student.changed@mdohs.test","phone":""}'
expect_status 201 "Student submits own contact change"
STUDENT_CONTACT_REQUEST_ID="$(printf '%s' "$LAST_BODY" | json_value requestId)"
STUDENT_PENDING_COOKIE="$TMP/student-pending.cookie"
student_pending_csrf="$(get_csrf "$STUDENT_PENDING_COOKIE")"
api_request "$STUDENT_PENDING_COOKIE" POST "/api/auth/login" "$student_pending_csrf" \
  '{"studentId":"M001","identifier":"student.changed@mdohs.test","password":"Studnt1","academyCode":"MDOHS-2026"}'
expect_status 401 "Pending Student email cannot log in"
api_request "$PRINCIPAL_COOKIE" POST "/api/contact-change-requests/$STUDENT_CONTACT_REQUEST_ID" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves Student contact change"
api_request "$STUDENT_COOKIE" POST "/api/auth/login" "$student_csrf" \
  '{"studentId":"M001","identifier":"student.changed@mdohs.test","password":"Studnt1","academyCode":"MDOHS-2026"}'
expect_status 200 "Student logs in with approved new email"
student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# Ustad can request a mobile change; Principal approval is required before activation.
api_request "$USTAD_COOKIE" POST "/api/contact-change-requests" "$ustad_csrf" \
  '{"applicantType":"ustad","email":"","phone":"+8801999999991"}'
expect_status 201 "Ustad submits own contact change"
USTAD_CONTACT_REQUEST_ID="$(printf '%s' "$LAST_BODY" | json_value requestId)"
USTAD_PENDING_COOKIE="$TMP/ustad-pending.cookie"
ustad_pending_csrf="$(get_csrf "$USTAD_PENDING_COOKIE")"
api_request "$USTAD_PENDING_COOKIE" POST "/api/auth/login" "$ustad_pending_csrf" \
  '{"identifier":"+8801999999991","password":"Ustad1","academyCode":"MDOHS-2026"}'
expect_status 401 "Pending Ustad mobile cannot log in"
api_request "$PRINCIPAL_COOKIE" POST "/api/contact-change-requests/$USTAD_CONTACT_REQUEST_ID" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves Ustad contact change"
api_request "$USTAD_COOKIE" POST "/api/auth/login" "$ustad_csrf" \
  '{"identifier":"+8801999999991","password":"Ustad1","academyCode":"MDOHS-2026"}'
expect_status 200 "Ustad logs in with approved new mobile"
ustad_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# A phone-only Student can change mobile without supplying a nonexistent email.
api_request "$PHONE_STUDENT_COOKIE" POST "/api/contact-change-requests" "$phone_student_csrf" \
  '{"applicantType":"student","email":"","phone":"+8801712345679"}'
expect_status 201 "Phone-only Student submits contact change without email"
PHONE_ONLY_REQUEST_ID="$(printf '%s' "$LAST_BODY" | json_value requestId)"
api_request "$PRINCIPAL_COOKIE" POST "/api/contact-change-requests/$PHONE_ONLY_REQUEST_ID" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves phone-only Student contact change"
api_request "$PHONE_STUDENT_COOKIE" POST "/api/auth/login" "$phone_student_csrf" \
  '{"studentId":"M002","identifier":"+8801712345679","password":"Phone1","academyCode":"MDOHS-2026"}'
expect_status 200 "Phone-only Student logs in with approved new mobile"

# Principal can release a Student; released account loses access.

api_request "$PRINCIPAL_COOKIE" POST "/api/students/$STUDENT_ID/release" "$principal_csrf" ""
expect_status 200 "Principal releases Student"
api_request "$STUDENT_COOKIE" GET "/api/auth/me" "" ""
expect_status 403 "Released Student account is blocked"

# Siblings may share a guardian phone; each account remains isolated by its own Student ID.
DUPLICATE_PHONE_COOKIE="$TMP/duplicate-phone.cookie"
duplicate_phone_csrf="$(get_csrf "$DUPLICATE_PHONE_COOKIE")"
api_request "$DUPLICATE_PHONE_COOKIE" POST "/api/auth/register" "$duplicate_phone_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Sibling Student","phone":"+8801712345678","password":"Sibling1"}'
expect_status 202 "Sibling registration with shared guardian phone"
SIBLING_ID="$(printf '%s' "$LAST_BODY" | json_value userId)"
api_request "$PRINCIPAL_COOKIE" GET "/api/approvals" "" ""
SIBLING_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if (($item["requested_role"] ?? "") === "student" && ($item["user_id"] ?? 0) == (int)$argv[1]) { echo $item["id"]; break; }
' "$SIBLING_ID")"
[[ -n "$SIBLING_APPROVAL_ID" ]] || fail "Sibling approval request missing"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$SIBLING_APPROVAL_ID/decision" "$principal_csrf" "$STUDENT_APPROVAL_BODY"
expect_status 200 "Principal approves sibling Student"
api_request "$PRINCIPAL_COOKIE" PATCH "/api/students/$SIBLING_ID" "$principal_csrf" '{"roll":"M003","level":"primary"}'
expect_status 200 "Principal assigns sibling Student ID"
api_request "$DUPLICATE_PHONE_COOKIE" POST "/api/auth/login" "$duplicate_phone_csrf" \
  '{"studentId":"M003","identifier":"+8801712345678","password":"Sibling1","academyCode":"MDOHS-2026"}'
expect_status 200 "Sibling logs in with own Student ID and shared mobile"

# Duplicate account registration must be rejected by the database unique constraint.
DUPLICATE_COOKIE="$TMP/duplicate.cookie"
duplicate_csrf="$(get_csrf "$DUPLICATE_COOKIE")"
api_request "$DUPLICATE_COOKIE" POST "/api/auth/register" "$duplicate_csrf" \
  '{"role":"student","dateOfBirth":"2015-04-23","academyCode":"MDOHS-2026","displayName":"Duplicate","email":"ustad@mdohs.test","password":"DuplicatePassword!2026"}'
expect_status 409 "Duplicate email registration"


# Student credentials directory is visible to Principal only within their tenant and to Vartex Admin globally.
api_request "$PRINCIPAL_COOKIE" GET "/api/student-credentials" "" ""
expect_status 200 "Principal reads own Academy Student credentials"
PRINCIPAL_CREDENTIAL_COUNT="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo count($d["items"] ?? []);')"
[[ "$PRINCIPAL_CREDENTIAL_COUNT" -ge 1 ]] || fail "Principal Student credentials directory is empty"
api_request "$ADMIN_COOKIE" GET "/api/student-credentials" "" ""
expect_status 200 "Vartex Admin reads cross-Academy Student credentials"
ADMIN_CREDENTIAL_HAS_ACADEMY="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if (($item["academy_code"] ?? "") === "MDOHS-2026") { echo "yes"; exit; }
  echo "no";
')"
[[ "$ADMIN_CREDENTIAL_HAS_ACADEMY" == "yes" ]] || fail "Vartex Admin global credentials list omitted MDOHS"

# Principal resets one Student password. The temporary credential is returned once and forces a change.
api_request "$PRINCIPAL_COOKIE" POST "/api/student-credentials/$SIBLING_ID/reset-password" "$principal_csrf" '{}'
expect_status 200 "Principal resets Student password"
TEMP_PASSWORD="$(printf '%s' "$LAST_BODY" | json_value temporaryPassword)"
[[ ${#TEMP_PASSWORD} -eq 12 ]] || fail "Temporary password was not generated with the expected length"
RESET_STUDENT_COOKIE="$TMP/reset-student.cookie"
reset_student_csrf="$(get_csrf "$RESET_STUDENT_COOKIE")"
api_request "$RESET_STUDENT_COOKIE" POST "/api/auth/login" "$reset_student_csrf" \
  "{\"studentId\":\"M003\",\"identifier\":\"+8801712345678\",\"password\":\"$TEMP_PASSWORD\",\"academyCode\":\"MDOHS-2026\"}"
expect_status 200 "Student logs in with one-time temporary password"
reset_student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"
MUST_CHANGE="$(printf '%s' "$LAST_BODY" | json_value user.must_change_password)"
[[ "$MUST_CHANGE" == "1" ]] || fail "Temporary-password login did not require a password change"
api_request "$RESET_STUDENT_COOKIE" GET "/api/students" "" ""
expect_status 403 "Temporary-password session cannot access normal API routes"
api_request "$RESET_STUDENT_COOKIE" POST "/api/auth/change-password" "$reset_student_csrf" \
  "{\"currentPassword\":\"$TEMP_PASSWORD\",\"newPassword\":\"SiblingNew1\"}"
expect_status 200 "Student completes forced password change"
api_request "$RESET_STUDENT_COOKIE" GET "/api/students" "" ""
expect_status 200 "Student normal access resumes after password change"

# Vartex Admin can also reset a Student password.
api_request "$ADMIN_COOKIE" POST "/api/student-credentials/$SIBLING_ID/reset-password" "$admin_csrf" '{}'
expect_status 200 "Vartex Admin resets Student password"

# Bulk CSV import creates pending Student accounts with generated IDs and one-time passwords.
printf 'student_id,full_name,email,mobile,guardian_name,guardian_mobile,level\n,Imported CSV Student,bulk.student@mdohs.test,,CSV Guardian,+8801712345688,primary\n, ,bad-row@mdohs.test,,Guardian,,primary\n' > "$TMP/student-roster.csv"
api_request_file "$PRINCIPAL_COOKIE" "/api/student-credentials/import" "$principal_csrf" "$TMP/student-roster.csv" student "MDOHS-2026"
expect_status 200 "Principal imports Student CSV roster"
[[ "$(printf '%s' "$LAST_BODY" | json_value created)" == "1" && "$(printf '%s' "$LAST_BODY" | json_value failed)" == "1" ]] || fail "Student CSV import did not report row-level success and failure"
BULK_STUDENT_USER_ID="$(printf '%s' "$LAST_BODY" | json_value items.0.userId)"
BULK_STUDENT_ID="$(printf '%s' "$LAST_BODY" | json_value items.0.loginId)"
BULK_STUDENT_PASSWORD="$(printf '%s' "$LAST_BODY" | json_value credentials.0.temporaryPassword)"
[[ "$BULK_STUDENT_ID" == MDOHS-2026-S-* && ${#BULK_STUDENT_PASSWORD} -eq 12 ]] || fail "Student CSV import did not generate Student ID and temporary password"
[[ "$(printf '%s' "$LAST_BODY" | json_value approvalRequired)" == "1" && "$(printf '%s' "$LAST_BODY" | json_value mustChangePassword)" == "1" ]] || fail "Imported Student did not require approval and forced password change"
BULK_STUDENT_COOKIE="$TMP/bulk-student.cookie"
api_request "$BULK_STUDENT_COOKIE" GET "/api/auth/me" "" ""
expect_status 200 "Student refreshes authenticated CSRF context"
bulk_student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"
[[ -n "$bulk_student_csrf" ]] || fail "Student CSRF token is empty"
api_request "$BULK_STUDENT_COOKIE" POST "/api/auth/login" "$bulk_student_csrf" \
  "{\"studentId\":\"$BULK_STUDENT_ID\",\"identifier\":\"bulk.student@mdohs.test\",\"password\":\"$BULK_STUDENT_PASSWORD\",\"academyCode\":\"MDOHS-2026\"}"
expect_status 403 "Imported Student cannot log in before Principal approval"
api_request "$PRINCIPAL_COOKIE" GET "/api/approvals" "" ""
BULK_STUDENT_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["user_id"]??0)===(int)$argv[1]){echo $item["id"];break;}' "$BULK_STUDENT_USER_ID")"
[[ -n "$BULK_STUDENT_APPROVAL_ID" ]] || fail "Imported Student approval request missing"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$BULK_STUDENT_APPROVAL_ID/decision" "$principal_csrf" "{\"decision\":\"approve\",\"ustadUserId\":$USTAD_ID}"
expect_status 200 "Principal approves imported Student"
api_request "$BULK_STUDENT_COOKIE" POST "/api/auth/login" "$bulk_student_csrf" \
  "{\"studentId\":\"$BULK_STUDENT_ID\",\"identifier\":\"bulk.student@mdohs.test\",\"password\":\"$BULK_STUDENT_PASSWORD\",\"academyCode\":\"MDOHS-2026\"}"
expect_status 200 "Imported Student logs in after approval"
bulk_student_csrf="$(get_csrf "$BULK_STUDENT_COOKIE")"
[[ "$(printf '%s' "$LAST_BODY" | json_value user.must_change_password)" == "1" ]] || fail "Imported Student temporary password did not force a change"
BULK_STUDENT_CHANGE_BODY="$(php -r 'echo json_encode(["currentPassword"=>$argv[1],"newPassword"=>"BulkStudentNew1"]);' "$BULK_STUDENT_PASSWORD")"
api_request "$BULK_STUDENT_COOKIE" POST "/api/auth/change-password" "$bulk_student_csrf" "$BULK_STUDENT_CHANGE_BODY"
expect_status 200 "Imported Student completes forced password change"
bulk_student_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"

# XLSX import exercises the first-sheet workbook parser and generated Ustad ID.
php "$ROOT/tests/create_xlsx_roster_fixture.php" "$TMP/ustad-roster.xlsx" ustad
BULK_USTAD_COOKIE="$TMP/bulk-ustad.cookie"
bulk_ustad_csrf="$(get_csrf "$BULK_USTAD_COOKIE")"
api_request_file "$PRINCIPAL_COOKIE" "/api/student-credentials/import" "$principal_csrf" "$TMP/ustad-roster.xlsx" ustad "MDOHS-2026"
expect_status 200 "Principal imports Ustad XLSX roster"
[[ "$(printf '%s' "$LAST_BODY" | json_value created)" == "1" && "$(printf '%s' "$LAST_BODY" | json_value failed)" == "0" ]] || fail "Ustad XLSX import did not create exactly one account"
BULK_USTAD_USER_ID="$(printf '%s' "$LAST_BODY" | json_value items.0.userId)"
BULK_USTAD_ID="$(printf '%s' "$LAST_BODY" | json_value items.0.loginId)"
BULK_USTAD_PASSWORD="$(printf '%s' "$LAST_BODY" | json_value credentials.0.temporaryPassword)"
[[ "$BULK_USTAD_ID" == U-* && ${#BULK_USTAD_PASSWORD} -eq 12 ]] || fail "Ustad XLSX import did not generate Ustad ID and temporary password"
api_request "$BULK_USTAD_COOKIE" POST "/api/auth/login" "$bulk_ustad_csrf" \
  "{\"identifier\":\"xlsx.ustad@mdohs.test\",\"password\":\"$BULK_USTAD_PASSWORD\",\"academyCode\":\"MDOHS-2026\"}"
expect_status 403 "Imported Ustad cannot log in before Principal approval"
api_request "$PRINCIPAL_COOKIE" GET "/api/approvals" "" ""
BULK_USTAD_APPROVAL_ID="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $item) if((int)($item["user_id"]??0)===(int)$argv[1]){echo $item["id"];break;}' "$BULK_USTAD_USER_ID")"
[[ -n "$BULK_USTAD_APPROVAL_ID" ]] || fail "Imported Ustad approval request missing"
api_request "$PRINCIPAL_COOKIE" POST "/api/approvals/$BULK_USTAD_APPROVAL_ID/decision" "$principal_csrf" '{"decision":"approve"}'
expect_status 200 "Principal approves imported Ustad"
api_request "$BULK_USTAD_COOKIE" POST "/api/auth/login" "$bulk_ustad_csrf" \
  "{\"identifier\":\"xlsx.ustad@mdohs.test\",\"password\":\"$BULK_USTAD_PASSWORD\",\"academyCode\":\"MDOHS-2026\"}"
expect_status 200 "Imported Ustad logs in after approval"
bulk_ustad_csrf="$(get_csrf "$BULK_USTAD_COOKIE")"
[[ "$(printf '%s' "$LAST_BODY" | json_value user.must_change_password)" == "1" ]] || fail "Imported Ustad temporary password did not force a change"
BULK_USTAD_CHANGE_BODY="$(php -r 'echo json_encode(["currentPassword"=>$argv[1],"newPassword"=>"BulkUstadNew1"]);' "$BULK_USTAD_PASSWORD")"
api_request "$BULK_USTAD_COOKIE" POST "/api/auth/change-password" "$bulk_ustad_csrf" "$BULK_USTAD_CHANGE_BODY"
expect_status 200 "Imported Ustad completes forced password change"
bulk_ustad_csrf="$(printf '%s' "$LAST_BODY" | json_value csrfToken)"
api_request "$PRINCIPAL_COOKIE" GET "/api/ustads" "" ""
expect_status 200 "Principal refreshes Ustad directory after XLSX import"
BULK_USTAD_DIRECTORY_ID="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);
  foreach (($d["items"] ?? []) as $item) if ((int)($item["user_id"] ?? 0) === (int)$argv[1]) { echo $item["ustad_id"] ?? ""; break; }
' "$BULK_USTAD_USER_ID")"
[[ "$BULK_USTAD_DIRECTORY_ID" == "$BULK_USTAD_ID" ]] || fail "Imported Ustad ID did not match the generated directory ID"

# Principal issues all three certificate types for an active Student; identities are server-derived.
api_request "$PRINCIPAL_COOKIE" POST "/api/certificates" "$principal_csrf" \
  "{\"studentUserId\":$BULK_STUDENT_USER_ID,\"certificateType\":\"studentship\",\"issueDate\":\"2026-12-15\",\"effectiveDate\":\"2026-11-01\",\"courseTitle\":\"Hifz\",\"remarks\":\"Current student\"}"
expect_status 201 "Principal issues Studentship Certificate"
STUDENTSHIP_CERT_ID="$(printf '%s' "$LAST_BODY" | json_value certificate.id)"
STUDENTSHIP_CERT_NO="$(printf '%s' "$LAST_BODY" | json_value certificate.certificateNo)"
[[ "$STUDENTSHIP_CERT_NO" == MDOHS-2026-SC-2026-* ]] || fail "Studentship certificate number format is incorrect"

api_request "$PRINCIPAL_COOKIE" POST "/api/certificates" "$principal_csrf" \
  "{\"studentUserId\":$BULK_STUDENT_USER_ID,\"certificateType\":\"transfer\",\"issueDate\":\"2026-12-15\",\"effectiveDate\":\"2026-12-15\",\"reason\":\"Family relocation\",\"remarks\":\"Transfer requested\"}"
expect_status 201 "Principal issues Transfer Certificate"
TRANSFER_CERT_ID="$(printf '%s' "$LAST_BODY" | json_value certificate.id)"
TRANSFER_CERT_NO="$(printf '%s' "$LAST_BODY" | json_value certificate.certificateNo)"
[[ "$TRANSFER_CERT_NO" == MDOHS-2026-TC-2026-* ]] || fail "Transfer certificate number format is incorrect"

api_request "$PRINCIPAL_COOKIE" POST "/api/certificates" "$principal_csrf" \
  "{\"studentUserId\":$BULK_STUDENT_USER_ID,\"certificateType\":\"completion\",\"issueDate\":\"2026-12-15\",\"effectiveDate\":\"2026-12-15\",\"courseTitle\":\"Hifz Completion\",\"remarks\":\"Completed\"}"
expect_status 201 "Principal issues Completion Certificate"
COMPLETION_CERT_ID="$(printf '%s' "$LAST_BODY" | json_value certificate.id)"
COMPLETION_CERT_NO="$(printf '%s' "$LAST_BODY" | json_value certificate.certificateNo)"
[[ "$COMPLETION_CERT_NO" == MDOHS-2026-CC-2026-* ]] || fail "Completion certificate number format is incorrect"
[[ "$STUDENTSHIP_CERT_NO" != "$TRANSFER_CERT_NO" && "$TRANSFER_CERT_NO" != "$COMPLETION_CERT_NO" ]] || fail "Certificate numbers are not unique"

api_request "$PRINCIPAL_COOKIE" GET "/api/certificates" "" ""
expect_status 200 "Principal lists Academy certificates"
PRINCIPAL_BULK_CERT_COUNT="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo count(array_filter($d["items"]??[],static fn($x)=>(int)($x["student_user_id"]??0)===(int)$argv[1]));' "$BULK_STUDENT_USER_ID")"
[[ "$PRINCIPAL_BULK_CERT_COUNT" == "3" ]] || fail "Principal certificate list did not return all three certificate types"

api_request "$BULK_STUDENT_COOKIE" GET "/api/certificates" "" ""
expect_status 200 "Student lists own certificates"
STUDENT_CERT_SCOPE="$(printf '%s' "$LAST_BODY" | php -r '
  $d=json_decode(stream_get_contents(STDIN),true);$items=$d["items"]??[];
  $other=count(array_filter($items,static fn($x)=>(int)($x["student_user_id"]??0)!==(int)$argv[1]));
  echo count($items).":".$other;
' "$BULK_STUDENT_USER_ID")"
[[ "$STUDENT_CERT_SCOPE" == "3:0" ]] || fail "Student certificate list leaked another Student or omitted own certificates"

api_request "$USTAD_COOKIE" GET "/api/certificates" "" ""
expect_status 200 "Assigned Ustad lists Student certificates"
USTAD_BULK_CERT_COUNT="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); echo count(array_filter($d["items"]??[],static fn($x)=>(int)($x["student_user_id"]??0)===(int)$argv[1]));' "$BULK_STUDENT_USER_ID")"
[[ "$USTAD_BULK_CERT_COUNT" == "3" ]] || fail "Assigned Ustad could not view the Student's certificates"

ustad_csrf="$(get_csrf "$USTAD_COOKIE")"
api_request "$USTAD_COOKIE" POST "/api/certificates" "$ustad_csrf" \
  "{\"studentUserId\":$BULK_STUDENT_USER_ID,\"certificateType\":\"studentship\",\"issueDate\":\"2026-12-15\"}"
expect_status 403 "Ustad cannot issue certificates"
bulk_student_csrf="$(get_csrf "$BULK_STUDENT_COOKIE")"
api_request "$BULK_STUDENT_COOKIE" POST "/api/certificates" "$bulk_student_csrf" \
  "{\"studentUserId\":$BULK_STUDENT_USER_ID,\"certificateType\":\"studentship\",\"issueDate\":\"2026-12-15\"}"
expect_status 403 "Student cannot issue certificates"

api_request "$PRINCIPAL_COOKIE" PATCH "/api/certificates/$TRANSFER_CERT_ID/revoke" "$principal_csrf" '{"reason":"Test revocation: issued in error"}'
expect_status 200 "Principal revokes a certificate with an audit reason"
api_request "$PRINCIPAL_COOKIE" GET "/api/certificates" "" ""
TRANSFER_CERT_STATUS="$(printf '%s' "$LAST_BODY" | php -r '$d=json_decode(stream_get_contents(STDIN),true); foreach(($d["items"]??[]) as $x) if((int)($x["id"]??0)===(int)$argv[1]){echo $x["status"]??"";break;}' "$TRANSFER_CERT_ID")"
[[ "$TRANSFER_CERT_STATUS" == "revoked" ]] || fail "Certificate revocation was not persisted"

echo "PASS: PHP API auth, credential export/reset, CSV/XLSX roster import, generated Student/Ustad IDs, one-time passwords, approval and forced password change, Transfer/Studentship/Completion certificates, certificate privacy and revocation, contact-change requests, Guardian identity, tenant roles, roster persistence, assignment, Hifz lessons, recitation submissions/reviews, release, audit, and Jitsi-room smoke tests"
