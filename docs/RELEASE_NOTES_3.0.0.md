# Floun 3.0.0 Release Notes

Status: production release candidate under local verification. It has not been tagged, uploaded, or published.

## Release Theme

Floun 3 rebuilds the complete extension experience with the Kryv Labs Teal design system and its soft glass look while preserving the hardened scan, privacy, report, and device-local BYOK behavior from 2.1.

## Highlights

- Replaced hand-built popup controls and surfaces with published `@kryv/teal@1.6.1` components, and moved the popup to the Teal soft glass look. Floun holds no colours, blur, shadows or radii of its own; they all come from Teal tokens.
- Turns the blurred glass off by itself when the browser has no GPU, so a dialog blur never shows a sharp ghost of the page behind it. The answer is one `on` or `off` display setting kept in the popup's local storage; it is described in the privacy texts.
- Introduced a compact 400 px scan workspace with a clearer primary action, readiness state, status badges, warnings, expandable evidence, and report action.
- Added a lowercase teal `floun` wordmark and regenerated the extension icons.
- Replaced the swimming loader with a branded radar animation that respects reduced-motion preferences.
- Moved AI drafting into an accessible Teal dialog with Teal fields, checkbox semantics, alerts, saved-key card, replacement flow, and removal action.
- Corrected what the report and popup say: each TLS suite shows the protocol SSL Labs reported (TLS 1.2 ECDHE suites are no longer labelled TLS 1.3), a hybrid post-quantum group is reported only when SSL Labs lists it, a partial scan is labelled as partial, cipher names wrap only after an underscore, a short SSL Labs network failure is retried and the message says the TLS check could not be reached, a restricted page is reported as not scannable, the PDF cover is balanced, a finding keeps its heading with its first rows in the PDF, a hybrid ML-KEM group is described as protecting TLS 1.3 connections only, each rule shows the date its content was last reviewed, and the store texts and pictures say that the scanned hostname goes to SSL Labs on each scan and no longer call the scan local. Before and after pages are in `docs/release/3.0.0/report-truth/`.
- Preserved on-demand active-tab scanning, SSL Labs transport evidence, redacted PDF generation, DeepSeek consent, device-local key persistence, and deletion hardening.

## Store Pictures

The Chrome Web Store pictures in `docs/store/assets/` show the 3.0.0 look: three 1280x800 screenshots (a finished scan, results with an open section, the PDF report) and the 440x280 promotional tile. They are listed in `docs/store/CHROME_WEB_STORE_LISTING.md` and checked by `npm run store:check`.

## Verification

From `floun/`:

```bash
npm ci
npm run release:check
npm run qa:extension:load
npm run qa:chrome:flows
npm run release:ready
npm run release:publish:check
```

The canonical artifact is `floun/release/floun-3.0.0.zip`; `floun/release/floun-3.0.zip` is a byte-identical alias. Exact hashes, archive entries, and Chrome-flow evidence are recorded in `docs/release/3.0.0/QA_EVIDENCE.md`.

## Publication Boundary

Tagging, Chrome Web Store upload, reviewer approval, rollout, and post-release monitoring are separate operational actions.
