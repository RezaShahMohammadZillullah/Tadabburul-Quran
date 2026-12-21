#!/usr/bin/env python3
"""End-to-end API flow used to prove SQLite and MySQL behave the same.
Usage: api_flow.py BASE_URL   (prints a normalised JSON summary; exit 1 on a failed expectation)"""
import json, sys, urllib.request, urllib.error, http.cookiejar, re

base = sys.argv[1].rstrip('/')
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
csrf = {'t': ''}
failures = []
summary = []

def call(method, route, body=None, query='', expect=None, label=None):
    url = f'{base}/router.php?route={route}{query}'
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if csrf['t']: req.add_header('X-CSRF-Token', csrf['t'])
    try:
        resp = opener.open(req); status = resp.status; raw = resp.read()
    except urllib.error.HTTPError as e:
        status = e.code; raw = e.read()
    try: payload = json.loads(raw)
    except Exception: payload = {'_raw': raw[:200].decode('utf8', 'replace')}
    name = label or f'{method} {route}'
    ok = expect is None or status == expect
    summary.append({'step': name, 'status': status, 'error': payload.get('error')})
    if not ok:
        failures.append(f'{name}: expected {expect}, got {status} {payload}')
    return payload

def refresh_csrf():
    csrf['t'] = ''
    csrf['t'] = call('GET', 'csrf', expect=200)['csrfToken']

refresh_csrf()
call('POST', 'admin/bootstrap', {'bootstrapKey': 'testkey', 'email': 'admin@example.com', 'displayName': 'Admin', 'password': 'AdminPass123'}, expect=201)
call('POST', 'admin/bootstrap', {'bootstrapKey': 'testkey', 'email': 'admin2@example.com', 'displayName': 'Admin', 'password': 'AdminPass123'}, expect=409, label='bootstrap twice rejected')
call('POST', 'auth/login', {'role': 'vartex_admin', 'identifier': 'admin@example.com', 'password': 'wrong-password'}, expect=401, label='login wrong password')
login = call('POST', 'auth/login', {'role': 'vartex_admin', 'identifier': 'admin@example.com', 'password': 'AdminPass123'}, expect=200, label='admin login')
refresh_csrf()
ac = call('POST', 'admin/academies', {'name': 'Uttoron Coaching'}, expect=201)['academy']['code']
summary.append({'academyCodePrefix': ac.split('-')[0]})

# principal registers and the platform admin approves
call('POST', 'auth/register', {'role': 'principal', 'academyCode': ac, 'email': 'principal@example.com', 'displayName': 'Principal One', 'password': 'PrincipalPass1'}, expect=202)
call('POST', 'auth/register', {'role': 'principal', 'academyCode': ac, 'email': 'other@example.com', 'displayName': 'Second Principal', 'password': 'PrincipalPass1'}, expect=409, label='second principal rejected')
items = call('GET', 'approvals', expect=200)['items']
assert len(items) == 1, items
call('POST', f"approvals/{items[0]['id']}/decision", {'decision': 'approve'}, expect=200, label='admin approves principal')
call('GET', 'admin/academies', expect=200, label='admin lists academies')
call('GET', 'admin/overview', expect=200, label='admin overview')
call('POST', 'auth/logout', {}, expect=200)
refresh_csrf()

call('POST', 'auth/login', {'role': 'principal', 'identifier': 'principal@example.com', 'password': 'PrincipalPass1', 'academyCode': ac}, expect=200, label='principal login')
refresh_csrf()

# staff + student registration, principal approvals
call('POST', 'auth/register', {'role': 'ustad', 'academyCode': ac, 'email': 'teacher@example.com', 'displayName': 'Teacher One', 'password': 'TeacherPass1', 'specialty': 'Physics'}, expect=202, label='teacher registers')
call('POST', 'auth/register', {'role': 'ustad', 'academyCode': ac, 'email': 'PRINCIPAL@example.com', 'displayName': 'Dup', 'password': 'TeacherPass1'}, expect=409, label='staff email duplicate (case-insens.) rejected')
call('POST', 'auth/register', {'role': 'student', 'academyCode': ac, 'email': 'parent@example.com', 'displayName': 'Student One', 'password': 'StudentPass1', 'dateOfBirth': '2008-03-04', 'guardianName': 'Parent', 'guardianPhone': '01711111111'}, expect=202, label='student registers')
call('POST', 'auth/register', {'role': 'student', 'academyCode': ac, 'email': 'parent@example.com', 'displayName': 'Student Two', 'password': 'StudentPass1', 'dateOfBirth': '2009-06-07'}, expect=202, label='students may share a parent email')
items = call('GET', 'approvals', expect=200, label='principal sees approvals')['items']
assert len(items) == 3, items
by_role = {}
for it in items: by_role.setdefault(it['requested_role'], []).append(it)
call('POST', f"approvals/{by_role['ustad'][0]['id']}/decision", {'decision': 'approve'}, expect=200, label='principal approves ustad')
ustads = call('GET', 'ustads', expect=200, label='GET ustads')['items']
ustad_id = ustads[0].get('user_id') or ustads[0].get('id')
for n, it in enumerate(by_role['student']):
    call('POST', f"approvals/{it['id']}/decision", {'decision': 'approve', 'ustadUserId': ustad_id, 'roll': f'ST-{n+1:03d}', 'level': 'mid'}, expect=200, label='principal approves student with teacher + id')
for n, it in enumerate(by_role['student']):
    call('PATCH', f"students/{it['user_id']}", {'roll': f'ST-{n+1:03d}', 'level': 'mid', 'ustadUserId': ustad_id}, expect=200, label='set student id')
call('PATCH', f"students/{by_role['student'][1]['user_id']}", {'roll': 'ST-001', 'ustadUserId': ustad_id}, expect=409, label='duplicate student id rejected (trigger)')
students = call('GET', 'students', expect=200)['items']
summary.append({'counts': {'students': len(students), 'ustads': len(ustads)}})
creds = call('GET', 'student-credentials', expect=200)['items']
summary.append({'credentialRows': len(creds), 'ustadIdFormat': re.sub(r'\d', '9', ustads[0].get('ustad_id', '')) if ustads else None})

# notifications, audit logs, branding, contact change
sid = students[0].get('user_id') or students[0].get('id')
call('POST', 'notifications', {'recipientUserId': sid, 'title': 'Welcome', 'body': 'Class starts Sunday'}, expect=201, label='send notification')
notes = call('GET', 'notifications', expect=200)
summary.append({'notificationsVisibleToPrincipal': len(notes.get('items', []))})
call('PATCH', 'academy/branding', {'name': 'Uttoron Coaching Center', 'brandColor': '#0F766E'}, expect=200, label='update branding')
logs = call('GET', 'audit-logs', query='&limit=50', expect=200, label='audit logs with LIMIT ?')['items']
summary.append({'auditLogRows>0': len(logs) > 0})
call('GET', 'auth/me', expect=200)

print(json.dumps({'summary': summary, 'failures': failures}, indent=1, ensure_ascii=False))
sys.exit(1 if failures else 0)
