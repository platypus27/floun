# SSL Labs API v3 and v4

Status: recommendation, no code change. Written 2026-12-22 from the vendor's own documentation.

## What Floun uses today

The background worker calls `https://api.ssllabs.com/api/v3/analyze?host=<hostname>&fromCache=on&maxAge=24&all=done` and reads the TLS suites, the named groups and the leaf certificate signature algorithm. Only the hostname leaves the browser.

## What the vendor says

- Qualys announced API v4 and the end of v3 on 2023-10-17: v3 would be available until 2023-12-31 and deprecated from 2024-01-01 (`notifications.qualys.com`, "Introduction of API v4 for Qualys SSLLabs and deprecation of API v3"). The v3 responses still carry `Deprecation: Thu, 28 Sep 2023` and `Sunset: Mon, 01 Apr 2024` headers.
- On 2026-12-22 v3 still answers and still serves cached assessments, so the sunset has not been enforced. There is no published end date.
- v4 needs a one-time registration (`POST /api/v4/register`) with first name, last name, organisation and an organisation email address. Free mail providers such as Gmail, Yahoo and Hotmail are refused.
- Every v4 request must send that registered address in an `email` request header. An unregistered caller gets HTTP 441. The `info` call answered 403 without it.
- The v4 terms (ssllabs.com/about/terms.html, summarised in the API document) say the APIs are for testing your own infrastructure, that commercial use needs Qualys permission, and that end users must understand that Qualys's servers, not the local machine, carry out the assessment.
- Status codes, same in v3 and v4: 429 is a client rate problem, 503 and 529 mean down or overloaded and the client should wait about 15 to 30 minutes, 500 is an internal error.

## What happens to users if v3 stops

Every HTTPS scan would keep working for the page, JavaScript and token parts. The TLS and certificate parts would come back unavailable (an HTTP error, or no answer at all), so every scan would end as "Scan partial" with the plain message that the TLS check could not run, there would be no certificate finding and no TLS suite or key exchange group findings, and the PDF would say the scan was partial. Nothing would crash and no data would be wrong, but the extension would lose most of what makes it useful.

## Recommendation

1. Do not move to v4 inside 3.0.0. v3 works, the fallback behaviour is now clear and bounded, and a shared registration changes the privacy and terms picture.
2. Before the store listing is a year old, decide between two routes. (a) Register Kryv Labs as an organisation with a Kryv Labs address, ask Qualys in writing whether a free open source extension may use v4 with that one registered address, and keep the address in the package (it is not a secret, but anyone can then spend its rate limit). (b) Stop depending on a third party for TLS facts: run a small service of our own that probes the hostname, which also removes the shared quota but adds a server to run and a new privacy disclosure.
3. Either route needs the privacy texts to name the new recipient, and the `https://api.ssllabs.com/*` host permission changes only if the host does. Per-user registration is not workable: it asks every user for a name and a work email address.
4. Meanwhile watch for the first v3 failure: the transport adapter reports the HTTP status, so a v3 shutdown would show up as the same message in every scan and in user reports.
