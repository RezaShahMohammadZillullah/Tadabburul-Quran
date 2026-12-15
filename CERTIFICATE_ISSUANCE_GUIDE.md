# Academy Certificate Issuance Guide

## Certificate types
The Academy portal supports three recorded certificate types:
- **Transfer Certificate (TC):** requires a transfer reason; effective/leaving date is optional.
- **Studentship Certificate (SC):** certifies current active enrollment; course/level and effective date may be entered.
- **Completion Certificate (CC):** requires a course/level and completion date.

## Permissions and safeguards
- Only an authenticated **Principal** can issue or revoke a certificate.
- The selected Student must be approved, active, and belong to the Principal's Academy. Student name, Student ID, guardian and Academy name are resolved from the server database; they are not accepted from the browser as certificate identity.
- Students can view and print only their own certificates.
- Ustads can view certificates for Students currently assigned to them.
- Every certificate receives a unique number in the format `ACADEMYCODE-TYPE-YYYY-######`.
- Revocation requires a reason and is recorded in the audit log. Issued records are retained; they are not deleted.
- Issuing a Transfer Certificate does **not** automatically release or deactivate the Student. Enrollment changes remain a separate Principal action.

## Print / PDF
Use **Print / Save as PDF** on a certificate record. The browser print dialog can save the bilingual certificate as PDF. The current template includes Academy name, certificate number, Student name/ID, level, guardian, issue/effective dates, optional course/reason/remarks, and Principal signature/official-seal spaces.

The current template is a clean bilingual starter layout. Before official production issuance, the Academy should review the exact legal wording and provide any required logo, postal address, accreditation text, signature image or official seal artwork. No institutional logo or address is fabricated by the application.

## Storage
Certificate metadata is stored in the tenant-scoped `academy_certificates` SQLite table. It records issue/revocation status and issuer identity. No external PDF library or cPanel Terminal is required; printing is performed by the user's browser.
