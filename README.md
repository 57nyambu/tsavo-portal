# TSAVO Foundation — Ignite Scholarship application portal

A paperless application portal for the **Ignite Scholarship Programme** (2026 senior school / Grade 10 intake).
There are no logins. A family fills in a six-step form on a phone or a computer, uploads the supporting documents and gets a
reference number (e.g. `IGN-2026-00012`) by email. The foundation also gets an email for every new application.

```
api/   NestJS API, run by PM2 — validation, Cloudflare Turnstile, uploads, storage, Resend emails
web/   React + Vite — a static build served by nginx (no PM2)
```

## How it works

1. **Six steps:** Student and school → Family → Financial need → Recommendations → Documents → Review and submit.
   These cover every section of the official 6-page form (Parts A–E and the attachments checklist). Questions that depend on earlier answers appear only when
   they apply. A deceased parent asks for a death certificate; employment asks for a payslip; a guardian section appears when the
   applicant lives with one; and so on.
2. **Built for slow connections:** answers are saved on the device as the family types (localStorage), and documents are
   saved there too (IndexedDB). Phone photos are resized and re-encoded in the browser (about 5 MB down to about 200 KB),
   which also drops EXIF/GPS data. Uploads show progress.
3. **Recommendations:** the head teacher, chief and religious leader each sign and stamp one page. The portal prints a
   3-page recommendation form, prefilled with the applicant's details (`/recommendation-form`). The family photographs the pages
   and uploads them.
4. **Submitting** happens in two requests:
   - `POST /api/applications/precheck`: verifies Turnstile, validates every answer and the list of documents about to be uploaded,
     and rejects duplicate KJSEA index numbers. It returns a single-use **submission ticket** (valid for 60 minutes). Problems show up
     *before* the family spends data on uploads.
   - `POST /api/applications` (multipart, header `X-Submission-Ticket`): the ticket is checked **before** any file is read.
     Files are streamed to `tmp/`, checked by their content (magic bytes, not the file name), size-limited, stripped of EXIF
     and hashed. They are then moved into the application's folder, `application.json` is written, the database row is inserted (all or nothing),
     and both emails are sent.
5. **Applicant address:** the public application fixes the applicant’s county to Taita-Taveta. Constituency/sub-county, ward and
   village/sub-location are selectable from the County Government’s [CIDP III 2023–2027](https://taitatavetaassembly.go.ke/wp-content/uploads/2023/05/28th-February-CIDP-III-2023-27.pdf),
   which lists four constituencies/sub-counties, 20 wards and 90 sub-locations. The printed “village / sub-location” choices use those
   published sub-location names; the separate Location field remains available for more specific local detail. Parent, guardian and
   school addresses retain county selection so their actual locations can be recorded.

## Requirements

- Node.js **22+**, PM2, nginx (TLS via certbot)
- `better-sqlite3` installs a prebuilt binary on standard Linux x64. If none matches the server, `npm ci` compiles it, which needs
  `sudo apt install build-essential python3`
- A [Resend](https://resend.com) API key, with the sender domain verified in Resend
- A Cloudflare **Turnstile** widget (site key + secret key) for the portal's hostname

## Run it locally

```bash
# API → http://127.0.0.1:4310/api
cd api
cp .env.example .env        # set NODE_ENV=development; with keys left blank, Turnstile is off and emails are only logged
npm ci
npm run dev

# Web → http://localhost:5173 (proxies /api to the API)
cd ../web
npm ci
npm run dev
```

Tests (they boot the API against a throwaway storage folder): `cd api && npm test`

## Deploy on the VPS

```bash
# 1. Code
git clone https://github.com/57nyambu/tsavo-portal.git /home/tsavo-portal

# 2. Storage for documents + database (outside the repo and the web root)
sudo mkdir -p /var/lib/tsavo-ignite && sudo chown -R tom:tom /var/lib/tsavo-ignite

# 3. API under PM2
cd /home/tsavo-portal/api
cp .env.example .env && nano .env      # RESEND_API_KEY, TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY, STORAGE_DIR, MAIL_FROM …
npm ci && npm run build
pm2 start ecosystem.config.cjs && pm2 save

# 4. Web (static files, no PM2)
cd /home/tsavo-portal/web
npm ci && npm run build                 # → web/dist

# 5. nginx + TLS
sudo cp nginx.conf.example /etc/nginx/sites-available/ignite.tsavo.ke   # edit server_name / paths first
sudo ln -s /etc/nginx/sites-available/ignite.tsavo.ke /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ignite.tsavo.ke
```

Updating later:

```bash
cd /home/tsavo-portal && git pull
(cd api && npm ci && npm run build && pm2 reload ignite-portal-api)
(cd web && npm ci && npm run build)
```

In production the API refuses to start without `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` and `RESEND_API_KEY`.
`pm2 logs ignite-portal-api` shows startup errors.

## Configuration (`api/.env`)

| Variable | Purpose |
| --- | --- |
| `PORT`, `HOST` | Where the API listens (default `127.0.0.1:4310`; nginx proxies `/api` to it) |
| `STORAGE_DIR` | Documents + SQLite database. Use an absolute path, e.g. `/var/lib/tsavo-ignite` |
| `INTAKE_YEAR`, `REFERENCE_PREFIX` | Reference format `IGN-2026-00001`, and the age check on the date of birth |
| `APPLICATIONS_OPEN`, `APPLICATION_DEADLINE` | Close the portal manually or at a set time (ISO date with `+03:00`) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | From Cloudflare → Turnstile. The site key reaches the browser via `GET /api/meta`, so the web build needs no keys |
| `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_REPLY_TO` | Emails. `MAIL_FROM` defaults to `TSAVO Foundation Ignite <ignite@tsavo.ke>` |
| `ADMIN_EMAILS` | Comma-separated staff list that gets each new application |
| `TRUST_PROXY`, `TRUST_CF_CONNECTING_IP` | Real client IPs for rate limits. Set the second to `true` only if the site is proxied by Cloudflare |
| `MAX_SUBMISSION_MB` | Upload cap per application (keep `client_max_body_size` in nginx the same) |

The web app needs no configuration. `web/.env.example` only matters if the API is hosted on a different domain.

## Email (Resend)

- The domain in `MAIL_FROM` must be verified in Resend (Domains → add the DNS records). A subdomain such as `mail.tsavo.ke`
  works well.
- Every application sends **two emails**:
  - a confirmation to the contact address in the form (reference number, next steps, "this application is free");
  - a summary to `ADMIN_EMAILS`, with triage flags (priority county, KJSEA level, orphan status, disability), the
    endorsers and the document list. Its *Reply-To* is the family's address.
- Sends retry on network and 5xx errors and use Resend idempotency keys. The outcome (`SENT` / `FAILED` / `SKIPPED`) is recorded on each
  application row.

## Where documents are stored

```
STORAGE_DIR/
  database/ignite.sqlite                              index of applications (SQLite, WAL)
  applications/2026/IGN-2026-00001/
    application.json                                  all answers, summary, document list with SHA-256
    documents/IGN-2026-00001_passport-photo.jpg       files renamed by the server
    documents/IGN-2026-00001_mother-id-1.jpg
    …
  tmp/                                                uploads in progress (cleaned up automatically)
  exports/                                            CSV exports
```

- Nothing in `STORAGE_DIR` is ever served over HTTP. Folders are `750` and files `640`, owned by the PM2 user.
- Only JPG, PNG, WebP and PDF are accepted, checked by content. Photo slots accept images only. Limits are 5–10 MB per file.
- **Back up `STORAGE_DIR`.** It holds minors' personal data, so keep the backups encrypted and private. For a consistent copy
  of the database while the API runs: `sqlite3 /var/lib/tsavo-ignite/database/ignite.sqlite ".backup '/backups/ignite.sqlite'"`.

## Reviewing applications

- Each new application arrives by email (`ADMIN_EMAILS`).
- To export every application to a spreadsheet, run `cd api && npm run export:csv` → `STORAGE_DIR/exports/ignite-applications-2026-….csv`
  (`-- --all` for every year, `-- --out /path/file.csv` for a custom path).
- Files for one applicant are in `STORAGE_DIR/applications/<year>/<reference>/`.

## API

| Method | Path | |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness + database check |
| `GET` | `/api/meta` | Public settings for the web app (intake year, open/closed, Turnstile site key, contacts) |
| `POST` | `/api/applications/precheck` | JSON `{ turnstileToken, data, documents }` → `{ ticket, expiresAt }` |
| `POST` | `/api/applications` | Multipart: `data` (JSON) + one field per document; header `X-Submission-Ticket` → `{ reference, … }` |

Rate limits per client IP: 30 prechecks and 20 uploads per 10 minutes. This leaves room for a cyber café or school lab
submitting for several students.
