# Academy Bulk Roster Import Guide

## Supported files and limits
- UTF-8 CSV (`.csv`) or modern Excel workbook (`.xlsx`).
- Import up to **100 data rows** per batch; maximum uploaded file size is 5 MB.
- XLSX imports read the **first worksheet** only. Legacy binary `.xls` files are not supported; open them in Excel and save as `.xlsx` or CSV.
- Blank rows are ignored. Each invalid row is reported separately; valid rows in the same file can still be imported.

## Student CSV / Excel columns
Required:
- `full_name`
- At least one of `email` or `mobile`

Optional:
- `student_id` — if blank, the system generates an Academy-specific Student ID.
- `guardian_name`
- `guardian_mobile`
- `level` — `primary`, `mid`, or `pro`

Template headers:
`student_id,full_name,email,mobile,guardian_name,guardian_mobile,level`

## Ustad CSV / Excel columns
Required:
- `full_name`
- At least one of `email` or `mobile`

Optional:
- `specialty`

Template headers:
`full_name,email,mobile,specialty`

Ustad IDs are generated as a stable `U-######` identifier based on the immutable account ID. Student IDs are generated as `ACADEMYCODE-S-######` when the file does not supply a Student ID.

## Approval and first login
- Import creates **pending** Student/Ustad accounts; it does not bypass the existing Principal approval process.
- Principal must approve each imported account. A Student must also be assigned to an active Primary Ustad during approval.
- Each new account receives a randomly generated temporary password. The password is returned once in the import result and is not stored in plaintext.
- Save/download the one-time credentials file securely and deliver each credential only to the intended person.
- `must_change_password=1` is set for every imported account. The first successful login requires a password change.
- No existing account or roster row is overwritten. Duplicate Student IDs/rolls are rejected.

## Shared guardian contacts
Different Student accounts may share the same guardian email address or mobile number. Student login remains unambiguous because it requires the Student ID plus the registered email/mobile. Staff email/mobile uniqueness and Student/staff email collision protection remain enforced.

## cPanel PHP requirements for XLSX
CSV import does not require ZIP support. XLSX import requires:
- PHP `zip` extension (ZipArchive)
- PHP `xml` extension (DOM/XML)
- `upload_max_filesize` at least 5M
- `post_max_size` at least 6M

In cPanel, use **Select PHP Version → Extensions** (or the hosting provider's PHP extension selector) to enable `zip` and `xml`. Use **MultiPHP INI Editor** (or the available PHP INI editor) to raise upload limits if needed. No cPanel Terminal or shell command is required.

If ZIP/XML is unavailable, the UI will explain that XLSX import cannot run; CSV import remains available.
