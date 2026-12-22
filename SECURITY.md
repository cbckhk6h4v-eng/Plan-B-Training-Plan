# Security

Bergen is a static, offline web app. It has no server, no accounts and no database: everything a user logs stays in their browser's local storage on their own phone.

## How the app is locked down

- **Referrer policy.** Both pages set `no-referrer`, so sites Bergen links to are not told the user came from Bergen.
- **Content Security Policy.** `index.html` and `download.html` carry a CSP that `tools/build.py` writes on every build. Only Bergen's own files and its own inline scripts (allowed by SHA-256 hash) can run. The only outside connections allowed are the MET Norway forecast API (api.met.no) and Spotify podcast embeds. If you add an inline script, just rebuild: the hash is recomputed. If you add a new outside service, add its host to `with_csp()` in `tools/build.py`.
- **Privacy controls.** Settings → Privacy lets the user stop saving GPS route shapes, delete saved routes, or wipe all Bergen data on the phone.
- **Repository.** Secret scanning, push protection and Dependabot are on. A ruleset on `main` requires a pull request and blocks force pushes and deletion.

## Reporting a problem

Open a private security advisory on this repository (Security → Report a vulnerability) rather than a public issue.
