# Main App ↔ Academy User Panel Navigation

The Academy User Panel is served by the Main App's existing tenant route; it is not a separate external URL.

## Open the User Panel from the Main App
1. Open **Settings** in the Main App.
2. In **Academy User Panel**, enter the Academy Code supplied by the institution (for example, `MDOHS-2026`).
3. Select **Open User Panel**.
4. The app opens the tenant-specific route `/?academy=ACADEMY_CODE`. The Academy Portal then displays the correct institution login and data context.

The code is normalized to uppercase and validated before navigation. The server still enforces tenant isolation; a URL parameter is not an authorization credential.

## Return to the Main App
The Academy Portal header includes **মূল অ্যাপ**. Selecting it closes the portal and removes the `academy` query parameter from the browser URL, returning to the Main App.

## Existing Vartex Admin navigation
The Vartex Admin academy list can open a specific tenant using the same `?academy=CODE` route.

No separate User Panel hostname or unverified URL is hard-coded.
