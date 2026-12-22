# Chrome Web Store Listing Copy

## Listing Metadata

- Name: Floun
- Category: Developer Tools
- Language: English
- Homepage URL: `https://github.com/platypus27/Floun`
- Support contact: `ngaoyu27@gmail.com`

## Short Description

Lightweight crypto-readiness scanner with optional DeepSeek V4 Flash report drafting for TLS, certificates, JavaScript crypto patterns, and token hygiene signals.

## Detailed Description

Floun is a lightweight Chrome extension for crypto-readiness and migration planning. It scans the active HTTP or HTTPS tab on demand and reports browser-visible cryptography signals that may matter for post-quantum migration work.

Floun 3 introduces a complete interface built with the Kryv Labs Teal design system and its soft glass look, including accessible scan controls, status cards, warnings, settings, and expandable evidence.

The page checks (JavaScript patterns, session-token signals) run in your browser. The TLS and certificate checks do not: they need the public SSL Labs service, so the hostname of each scanned site is sent to SSL Labs at the moment of the scan.

Floun focuses on practical inventory signals rather than broad vulnerability scanning. It highlights known weak or deprecated cryptography such as MD5, SHA-1, DES, 3DES, and RC4 as vulnerable findings, while treating classical or unclassified TLS and certificate algorithms as review items for migration planning.

Core capabilities:

- On-demand active-tab scanning.
- JavaScript crypto-pattern detection.
- Session-token heuristic checks with redacted evidence.
- TLS and certificate metadata checks through the public SSL Labs service. Each time you click Scan current site, Floun sends the site's hostname, and nothing else from the page, to SSL Labs, and SSL Labs tests that site from its own servers. Nothing is sent before you click.
- Explainable findings with severity, confidence, rationale, limitations, recommendations, rule IDs, and references.
- Redacted PDF report generation.
- Complete popup interface built with the Kryv Labs Teal design system.
- Optional DeepSeek V4 Flash-drafted report sections through a user-supplied DeepSeek API key, saved on this device and enabled only after explicit consent in AI drafting.

Scope boundaries:

- Floun is not a definitive vulnerability scanner.
- Floun does not scan dependencies, CSP, cookies, mixed content, endpoints, or application authorization.
- Floun does not request broad `<all_urls>` or `file://` permissions.
- Floun reads a bounded amount of each page. When a page is larger than those limits the scan is marked **Partial scan** and says why.
- Findings should be validated with infrastructure owners before remediation decisions.

## Reviewer Notes

No account, paid service, or credentials are required to test the extension.

Suggested review flow:

1. Load the unpacked extension from `build/` or upload `release/floun-3.0.0.zip`.
2. Open an HTTPS site and click **Scan current site**.
3. Confirm findings and adapter status warnings render in the popup. TLS and certificate evidence comes from the public SSL Labs API; if it is busy or has no result for a host, the popup shows a warning for that part and still shows the rest.
4. Generate a PDF report and confirm raw token values are not exposed.
5. Optional local fixture: serve `floun/fixtures/` with `npm run fixture:server` and scan `http://127.0.0.1:4174/crypto-readiness.html`.

The store package contains no API key. Optional DeepSeek drafting is off by default. Users provide their own key once per Chrome installation, review the in-product disclosure, and explicitly consent before any redacted report findings are sent to DeepSeek. The key is saved on this device, is not synced between devices, and can be replaced or removed from AI drafting.

## Required Store Assets

- Extension icon: `floun/public/icons/icon_128.png`
- Screenshot, finished scan: `docs/store/assets/floun-store-screenshot-1280x800.png`
- Screenshot, results with an open section: `docs/store/assets/floun-store-screenshot-results-1280x800.png`
- Screenshot, PDF report: `docs/store/assets/floun-store-screenshot-report-1280x800.png`
- Small promotional image: `docs/store/assets/floun-small-promo-440x280.png`

The store allows up to five screenshots; these three are all 1280x800 PNGs without transparency.

## Asset Sources

- `docs/store/assets/floun-store-screenshot-source.html` is the layout of the three screenshots (`?scene=scan`, `?scene=results`, `?scene=report`). `docs/brand/floun-v3-promo.svg` is the source of the small promotional image. `npm run store:render` in `floun/` renders all four PNGs from them.
- `docs/store/assets/floun-popup-cloudflare.png` and `floun-popup-results.png` are 400x600 captures of the production build in a real browser with a real GPU (soft glass on), scanning the public `https://www.wikipedia.org/` page after a finished scan with no warnings. `floun-report-page.png` is the cover of the PDF report generated from that scan. The first file keeps its original name.
