# Floun Privacy Policy

Effective date: December 22, 2026

Floun is a lightweight Chrome extension for crypto-readiness and migration signal scanning. It runs on demand when the user clicks **Scan current site**.

## Data Floun Processes

Floun may process the active tab URL locally to build scan target metadata. Target URL metadata is minimized to the tab origin before it is sent to the background worker, removing paths, credentials, query strings, and fragments. Floun may also process the active tab hostname, page metadata, bounded same-origin JavaScript text, sanitized same-origin script locations, TLS metadata, certificate metadata, and bounded browser-visible token candidates that match local session-token heuristics.

Token findings are redacted before being displayed in reports. Floun does not intentionally collect passwords, payment information, personal communications, browsing history, or files from the user's device.

## Network Requests

Floun sends the scanned hostname to SSL Labs to retrieve TLS and leaf-certificate signature metadata. This happens each time the user clicks **Scan current site** on an HTTP or HTTPS tab, and at no other time. Only the hostname is sent: no path, query string, cookies, page content or token values. SSL Labs is a public third-party service and may connect to the scanned site from its own servers to test it; its own privacy terms apply to what it keeps. These requests are limited to the explicit host permission in the extension manifest.

If the user supplies their own DeepSeek API key and explicitly consents in AI drafting, Floun sends redacted report findings to DeepSeek V4 Flash at `https://api.deepseek.com` when the user generates a report. Raw token evidence is omitted from those requests.

The Chrome Web Store package contains no API key. Without both a user-owned key and consent, Floun uses local fallback report text and makes no request to DeepSeek.

## Storage and Retention

Floun keeps scan results in the extension popup flow while the user is using it. Generated PDF reports are saved only when the user chooses to create them. A user-owned DeepSeek API key and consent choice are stored in device-local extension storage. They persist across popup closes, browser restarts, and extension updates until the user removes them in AI drafting or the extension is uninstalled. The key is not stored in Chrome Sync.

Floun also keeps one display setting in the popup's own local storage on this device: whether the popup can use its blurred glass look. It is the single word `on` or `off`, worked out locally from whether the browser reports hardware graphics acceleration. It contains no personal data, is not sent anywhere, and is removed when Floun is uninstalled.

Floun does not sell user data, use it for advertising, or share raw token values with third parties.

## Permissions

Floun uses `activeTab` and `scripting` for user-initiated scans of the active tab. It uses `storage` for the device-local key and consent choice. It uses explicit host permissions for SSL Labs transport metadata lookups and optional, consented DeepSeek report drafting.

Floun does not request `<all_urls>`, `file://`, cookies, browsing history, or always-on content-script permissions.

## Chrome Web Store Limited Use

Floun's use and transfer of user data complies with the Chrome Web Store User Data Policy, including its Limited Use requirements.

Floun uses user data only to provide its disclosed crypto-readiness scan and optional report-drafting features. It does not use or transfer user data for advertising, credit decisions, data brokerage, or unrelated purposes, and it does not permit humans to read the data except where required by law or security obligations.

## Contact

Questions or privacy requests can be sent to `ngaoyu27@gmail.com`.
