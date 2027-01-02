# Roar Wellness

Roar Wellness is a Next.js 15 site with a same-origin Node.js CMS API backed by PostgreSQL. Public pages fetch published CMS data directly from the API, so publishing content does not require a frontend rebuild. The `/inner-pages/` archive is category-driven and supports Treatments, Therapy, Mental healthcare, Main pages, Blog, and additional categories created in the CMS.

## Run locally

Use Node.js 24 or newer. Configure the CMS administrator password and an independent random signing secret before opening the admin:

```powershell
$env:CMS_ADMIN_PASSWORD = "use-a-strong-unique-password"
$env:CMS_SESSION_SECRET = "use-a-random-secret-at-least-32-characters-long"
$env:DATABASE_URL = "your-server-side-supabase-postgresql-connection-string"
# Optional; defaults to admin@roarwellness.org
$env:CMS_ADMIN_EMAIL = "admin@example.org"
npm run dev
```

The CMS is at `/admin`; sign in at `/admin-login` with the configured email and password. The application requires an initialized PostgreSQL database and does not create or seed CMS tables at runtime. Transfer the SQLite database once with the migration command below before starting a new deployment. Changing `CMS_ADMIN_PASSWORD` later does not reset an existing account; use the dashboard to change passwords and manage additional accounts.

Set `DATABASE_URL` to the Supabase PostgreSQL connection string for local development and deployment. Uploaded media is stored in `data/media` and served through `/api/media/:id`; set `CMS_MEDIA_DIRECTORY` to a writable persistent directory to change the storage location. Categories can be created and managed in the dashboard; items are assigned by category rather than inferred from their URL slug.

## CMS features

- Create, edit, publish, schedule, preview, archive, and delete categorized content. Edit page slugs, SEO title, description, keywords, and robots directives for pages, services, and articles; Open Graph and Twitter tags use those values and the featured image. Changed published URLs permanently redirect to their latest URL. Drafts and archived entries are not exposed to public APIs. Updates retain revision snapshots that can be restored.
- Manage custom category names and slugs; built-in categories are protected. Manage client testimonials from the dedicated Testimonials page, including quote, optional image, ordering, and publish status. Manage team profiles from the Team page, including role badge, biography, profile image, display order, and publish status; published profiles appear on the homepage and the Our Team page. Homepage facility and approach cards, FAQ entries, site metadata, homepage copy, and contact information are managed separately.
- Upload and manage images from the media library. Images are validated and normalized to WebP.
- Admin, editor, and viewer roles have separate permissions. Only administrators can manage accounts, delete content/categories/homepage cards, edit global settings, and restore backups.
- Administrators can review appointment enquiries, assign them to staff, set follow-up dates, and search/filter/paginate the inbox, including direct filters for new, unassigned, and overdue follow-ups. The inbox displays staff change history from the existing audit log. The admin overview links those queues and reports live media availability, notification outbox counts, scheduled-publishing status, and the latest outcome recorded by each scheduled backup/notification script. Administrators can requeue exhausted alerts after SMTP is configured. Job history cannot prove that the hosting scheduler is configured or detect a job that never launched; keep host-level failure alerts enabled. Staff activity is searchable and paginated, including sampled failed sign-in events. Analytics provides 7-, 30-, and 90-day page-view, consented unique-browser, phone-click, and WhatsApp-click totals with period comparisons. Enquiry records contain name, email, phone, source, workflow status, assignment, and follow-up date; they are retained until an administrator deletes them. The appointment form does not request a health history or free-text message. Do not add clinical notes to the enquiries inbox. Serve the production site over HTTPS and restrict access to the application database and media storage.
- Anonymous page views and phone/WhatsApp link clicks are counted by public page and timestamp whether optional analytics is accepted or declined. Consented unique-browser counts use a random first-party ID transformed with `CMS_SESSION_SECRET`; no raw visitor ID or IP address is stored. Unique-browser counts cover consenting browsers, not verified people, and expire after 12 months. Appointment conversion tracking and Google Analytics require explicit opt-in. Staff activity logs also expire after 12 months. Approximate staff location is not collected unless `CMS_TRUSTED_GEO_PROVIDER` is explicitly set to `vercel` or `cloudflare` behind that provider's trusted proxy. After deploying analytics event types, run `npm run cms:migrate:analytics` once against the production database before expecting click and unique-browser counts.
- Staff sessions expire after eight hours. Account holders can review and revoke their other active sessions from Security. The session list intentionally does not identify a device or retain IP address.
- Each CMS account can enable authenticator-app TOTP on the Security page. Configure `CMS_TOTP_ENCRYPTION_KEY` to encrypt secrets with a dedicated key; legacy secrets (and new secrets when that key is unset) depend on `CMS_SESSION_SECRET` until migrated. Save the one-time recovery codes securely, and keep the relevant keys and an encrypted database backup safe.
- Download and restore a JSON backup (including media files, revision history, enquiries, staff activity, analytics, and article engagement), or import a JSON legacy content export. User accounts, password hashes, MFA secrets, active sessions, rate limits, and pending notification jobs are deliberately excluded from backups.

Backups/restores replace CMS data and should be performed with care. A legacy import accepts exported JSON data; it does not connect to or migrate the separate PHP backend automatically. Export the PHP content first and review/import that JSON from Settings.

The current full backup format is version 3 and contains appointment enquiries (including contact details), analytics events, staff activity logs, content, media, and article engagement; versions 1 and 2 remain restorable. User accounts, password hashes, MFA secrets, sessions, rate limits, and pending notification jobs are excluded. Automated backups read a consistent PostgreSQL snapshot, gzip compression, and client-side AES-256-GCM encryption before upload to a private S3-compatible bucket. The encryption key is separate from the CMS secrets and the bucket. The job fails rather than publishing a fresh marker when a database/media read or upload fails. The freshness check downloads the latest object and verifies decryption and its backup structure; it does not replace periodic restoration into an isolated non-production CMS. Configure bucket versioning and lifecycle retention, restrict credentials to the backup prefix, and test an actual restore regularly. Decrypted JSON contains sensitive enquiry data: use a private directory and securely remove it after a restore.

Appointment submissions can send an internal SMTP alert after the enquiry is saved. Alerts go to `ENQUIRY_ALERT_TO` (defaults to `help@roarwellness.org`) and contain only the submission time and a link to the authenticated CMS inbox, not the enquirer's contact details. When SMTP is configured, a PostgreSQL outbox retries failed sends; run its processor periodically to deliver queued alerts. SMTP outages do not discard the enquiry. Without complete SMTP settings, enquiries continue to be saved but no alerts are queued, so administrators must monitor the inbox.

CMS image uploads accept JPEG, PNG, WebP, GIF, TIFF, and AVIF files up to 50 MB; uploads are normalized to WebP. Content editors can set featured-image alt text and a nine-point focal position, which is preserved in content revisions and backups and used by public detail pages, blog cards, and archive thumbnails. “Save & preview” saves the current draft before opening its real preview page.

The repository includes a published-content snapshot from the site's public WordPress REST API. On first database initialization, the CMS imports its 49 published pages and 40 published posts while preserving their WordPress slugs and SEO metadata. Main pages and service pages are assigned from the source page slug. WordPress posts remain in Blog unless their slugs are explicitly designated as service landing pages. Direct legacy page URLs redirect to `/inner-pages/?slug=<slug>` (retired therapy slugs go to the Therapy filter). To refresh the snapshot, run `npm run cms:sync-wordpress` and re-import the generated `data/wordpress-content.json` from Settings on an already initialized database. Public WordPress pages/posts only are available through the public API; unpublished drafts and private backend data require a separate authorized export.

Run `npm test` for the focused test suite and `npm run build` to verify a production build, then `npm start` to serve it. CI provisions a temporary PostgreSQL service for the revision-history integration test; locally, that test runs when `CMS_TEST_DATABASE_URL` is set and is otherwise skipped.

## Content API

- `GET /api/cms/categories` — list categories.
- `POST /api/cms/categories` and `DELETE /api/cms/categories/:id` — manage categories (CMS session required).
- `GET /api/cms/content` — list published content; filter with `?category=<slug>`.
- `GET /api/cms/content?all=1` — include drafts and archived items (CMS session required).
- `POST /api/cms/content`, `PUT /api/cms/content/:id`, and `DELETE /api/cms/content/:id` — manage content (CMS session required).
- Published content is also available from the existing `/api/content/pages` and `/api/content/services` URLs for site integrations.
- Published blog entries are available from `/api/content/blog`; homepage cards, FAQs, and site settings are available from `/api/content/home`, `/api/content/faqs`, and `/api/content/settings`.
- `GET /api/health` — no-store database and media-directory readiness check for external uptime monitoring. It does not expose off-site backup credentials or verify backup health; use `npm run cms:backup:check` for that.

Public content APIs return `Cache-Control: no-store`, so publishing or editing an item is reflected on the next frontend fetch. Rich-text HTML is sanitized before storage. Draft and archived content is never returned from public endpoints. Scheduled entries are published by `npm run cms:publish-due`; configure the hosting scheduler to run it every minute. Public content reads do not publish posts or perform retention cleanup. Run `npm run cms:maintenance` daily to remove expired analytics, activity, and temporary challenge/session records. Enquiries are not automatically deleted; only an administrator can delete them from the inbox.

## Deployment notes

PostgreSQL is the CMS database; configure the server-side `DATABASE_URL` connection string for Supabase. The application pool is limited to two connections per Node.js process to stay within Supabase session-pooler client limits; avoid increasing it unless the database's available connection quota is known. Uploaded CMS media still uses the local directory configured by `CMS_MEDIA_DIRECTORY` (default `data/media`), so that directory must be persistent across deployments and restarts. Set CMS secrets in the deployment environment; never expose them using a `NEXT_PUBLIC_` prefix. Set `CMS_TOTP_ENCRYPTION_KEY` to a separate random 32-byte base64 key. Existing authenticator secrets remain readable with `CMS_SESSION_SECRET` until migrated; run the documented key migration before rotating that session secret. The app applies database-backed limits of eight CMS sign-in requests per account email per 15 minutes, three verified appointment submissions per email and five per client IP per 15 minutes, ten CAPTCHA challenges per IP per minute, 120 non-page-view analytics events per IP per hour, and 30 article actions per IP per 15 minutes. Rate-limit identifiers are HMACed; raw IP addresses are not stored. `CMS_TRUSTED_PROXY_PROVIDER` selects the trusted proxy header and must match the hosting provider; ensure the proxy overwrites it. These limits are defense-in-depth, not substitutes for edge/platform-level limits or distributed-abuse controls. Configure deployment-level limits for `/api/cms/login`, `/api/appointment-captcha`, and `/api/appointment-requests`, plus external uptime monitoring against `/api/health` and checks for backup freshness. Audit-write failures are reported to server logs but do not roll back the admin action; the PostgreSQL audit log is not immutable or independently stored. Live Hostinger rate limits, persistent-storage behavior, off-site backups, log retention, and alerting must be verified in the hosting account; they cannot be confirmed from this repository. The CMS does not automatically migrate data from the separate PHP backend: provide a JSON export to import legacy content.

### Scheduled backups and enquiry alerts

Configure the server-side variables in `.env.example` using the hosting provider's secret store. The backup encryption key must be a base64-encoded 32-byte random key. Store it separately from the bucket and application secrets; without it, encrypted backups cannot be restored. Retain old encryption keys for as long as backups encrypted with them are retained, and run a new backup immediately after key rotation. S3 access should be restricted to writing the configured prefix and reading its objects/pointer for verification. Keep the bucket private, enable object versioning where supported, and set a lifecycle retention policy appropriate for sensitive enquiry data. The scripts do not delete old backup objects.

Configure the hosting scheduler for these commands (only schedule notification processing after all SMTP settings are in place):

- Every minute: `npm run cms:publish-due`
- Daily: `npm run cms:maintenance`
- Daily: `npm run cms:backup`
- Hourly: `npm run cms:backup:check`
- Every five minutes: `npm run cms:notifications:process`

Configure the hosting scheduler or external monitoring to alert on non-zero job exits. The backup check downloads and decrypts the latest backup and verifies its structure; it checks freshness against `CMS_BACKUP_MAX_AGE_HOURS` (default 26). Do not include that check on a public endpoint. New enquiries are queued and the form responds without waiting for SMTP; configure the five-minute worker to deliver alerts. The admin overview can verify SMTP connectivity, send a real test email to the configured alert recipient, process a batch of queued alerts, and queue legacy enquiries missing an outbox row. A successful connection test alone does not prove that a recipient accepted a message; check that the test email arrives. Queued alerts with no recorded attempts have not yet been handled by the worker. The notification processor retries failed SMTP delivery with backoff, up to eight attempts. Investigate exhausted retries; after resolving the SMTP issue, run `npm run cms:notifications:retry-exhausted` to requeue them. The inbox remains the source of truth for contacting enquirers.

The encrypted CMS backup contains content, revisions, settings, media, enquiries, audit/analytics records, and article engagement totals/like identities. It intentionally excludes CMS accounts, MFA secrets, sessions, rate limits, and pending notification jobs; restoring clears the current notification queue to avoid stale alerts. It is not a full PostgreSQL backup. Keep Supabase/provider-level backups enabled for complete recovery. Manual JSON exports are plaintext and contain personal enquiry data; store them encrypted and access-controlled.

The admin overview displays the latest outcome recorded by each scheduler script and lets an administrator requeue exhausted enquiry alerts after SMTP is configured. This history is written to the application PostgreSQL database; it cannot detect a scheduler that never launched a job, so keep host-level failure alerts enabled.

For a controlled restore, download the encrypted object from the private bucket and run `npm run cms:backup:decrypt -- <encrypted-file> <private-output.json>` on a trusted machine with the decryption key configured. The output is sensitive plaintext; restore it through Settings on a non-production CMS first, verify content, media, and enquiry data, and securely remove the plaintext file afterwards. Only restore to production after the staging restore succeeds and a fresh production backup has been verified.

### Hostinger Web App Hosting

Use a GitHub repository as the deployment source and select Node.js 24 or newer. The application build command is `npm ci && npm run build`; the start command is `npm start` (Next.js serves on the port supplied by the hosting platform). Configure these server-side environment variables in Hostinger before starting the app:

Inter is bundled with the application, so production builds do not need to download fonts from Google.

- `CMS_ADMIN_EMAIL` — initial admin email (optional; defaults to `admin@roarwellness.org`).
- `DATABASE_URL` — required Supabase PostgreSQL connection string; keep it server-side.
- `CMS_ADMIN_PASSWORD` — initial admin password; the account is copied from the migrated SQLite data.
- `CMS_SESSION_SECRET` — independent random secret of at least 32 characters.
- `CMS_TOTP_ENCRYPTION_KEY` — recommended separate base64-encoded random 32-byte key for MFA secrets; an optional `CMS_TOTP_ENCRYPTION_KEY_PREVIOUS` supports key rotation.
- `CMS_TRUSTED_PROXY_PROVIDER` — `hostinger` (default), `cloudflare`, or `vercel`; configure the matching trusted client-IP header at the proxy.
- `CMS_DATABASE_PATH` — optional local SQLite source path used only for the one-time import.
- `CMS_MEDIA_DIRECTORY` — optional directory on persistent writable storage for uploaded media.
- `CMS_BACKUP_ENCRYPTION_KEY`, `CMS_BACKUP_S3_BUCKET`, and `CMS_BACKUP_S3_REGION` — required for scheduled encrypted backups; optional `CMS_BACKUP_S3_ENDPOINT`, `CMS_BACKUP_S3_PREFIX`, and `CMS_BACKUP_S3_POINTER_KEY` configure S3-compatible destinations. Configure standard `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` credentials (and session token if applicable) with least-privilege access.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASSWORD` — required for SMTP-based enquiry alerts. `ENQUIRY_ALERT_FROM` defaults to `SMTP_USER`; `ENQUIRY_ALERT_TO` defaults to `help@roarwellness.org`. Use `SMTP_SECURE=true` with port 465, or `SMTP_SECURE=false` with port 587. `CMS_PUBLIC_URL` is optional.

For existing deployments, set `CMS_TOTP_ENCRYPTION_KEY` while keeping the current `CMS_SESSION_SECRET`, then run `npm run cms:totp:rotate-key` once against the production database. Verify the command succeeds before rotating `CMS_SESSION_SECRET`. To rotate the TOTP key later, set the new current key and the old key as `CMS_TOTP_ENCRYPTION_KEY_PREVIOUS`, run the command, and remove the previous key only after success.

#### SQLite-to-PostgreSQL data transfer

The one-time transfer command reads the SQLite file selected by `CMS_DATABASE_PATH` (default `data/cms.sqlite`) in read-only mode. It copies every user table, column, index, constraint, and row—including CMS accounts, sessions, MFA state, appointment enquiries, analytics, audit history, rate limits, notification jobs, and engagement data—and verifies each table's row count before committing. The destination PostgreSQL `public` schema must be empty; the command refuses to overwrite an existing schema. Media metadata is copied, but the file bytes are transferred separately.

Before a production transfer, make a verified backup and pause CMS writes so no enquiries or edits arrive during the snapshot. Run the command on a machine that can access both the actual persistent SQLite file and Supabase. Set `DIRECT_URL` (preferred for schema creation) or `DATABASE_URL`, and set `CMS_DATABASE_PATH` if the SQLite file is not at its default path. If the direct endpoint is unreachable from the migration machine, select the session-pooler URL explicitly with `--use-database-url`. The command intentionally requires explicit confirmation:

```powershell
npm run cms:migrate:postgres -- --apply --confirm-no-writes
```

The runtime now uses PostgreSQL only. Configure `DATABASE_URL` with the Supabase connection string after the schema and data have been imported. The SQLite database is used only as the one-time import source.

To copy uploaded CMS images, every referenced WordPress upload, and image files in `public` into PostgreSQL, run:

```powershell
npm run cms:assets:postgres -- --apply --use-database-url
```

The command scans SQLite and bundled application/content sources for legacy upload URLs, stores image bytes and source metadata in `site_media_assets`, downloads legacy uploads through `old.vedicgrace.com`, and verifies the stored byte count and SHA-256 for each asset before committing. It is repeatable and does not delete existing PostgreSQL rows or modify SQLite or public files. It does not change the app's runtime media route.

The database and uploaded files are not part of the Git repository. Keep `DATABASE_URL` available to the running app and ensure the `CMS_MEDIA_DIRECTORY` path persists across deployments and restarts, or serve media from shared object storage. The app also applies database-backed limits to CMS sign-in attempts per account email and appointment submissions per email; these do not replace edge/platform-level limits, especially for CAPTCHA challenge issuance or distributed abuse. Configure deployment-level rate limiting for `/api/cms/login`, `/api/appointment-captcha`, and `/api/appointment-requests`, plus external uptime/database/storage monitoring. Live Hostinger rate limits, persistent-storage behavior, off-site backups, scheduler, and alerting must be verified in the hosting account; they cannot be confirmed from this repository. The workflow in `.github/workflows/ci.yml` runs tests, a TypeScript check, and a production build on pushes and pull requests to `main`; connect the repository and enable automatic deployment from `main` in Hostinger separately.
