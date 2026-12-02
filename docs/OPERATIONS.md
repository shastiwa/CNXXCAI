# Operations

## Status
Pilot deployed on 2026-12-02 to Google Cloud Run. Switched to **live Helix (dev tenant)** the same day (see "Live Helix on the pilot"); BWF stays mock: project `gcp-cnx-use1-sbx-server-pr1` (sandbox), region `us-east1`, service `survey-pilot`, URL https://survey-pilot-61853451595.us-east1.run.app. Image `survey-management:v070`, runs as service account `survey-pilot`. Cloud SQL `survey-pilot` (PostgreSQL 16), bucket `gcp-cnx-use1-sbx-server-pr1-survey-pilot-files`. Checked as the signed-in developer: `/login` and the mock survey page load (200). **Not public yet** (an admin must grant `allUsers` the `roles/run.invoker` role on the service), the first admin is created with the steps below, and file upload to the bucket is not yet tested. No prod service exists.

## Run locally
```bash
npm install
cp .env.example .env        # then set real random values (see .env.example)
npx prisma generate
npx prisma db push
npm run db:seed             # writes random passwords to .seed-credentials.txt (gitignored)
npm run dev
```
Note: this machine blocks npm install scripts, so run `npx prisma generate` yourself after `npm install`.

## Secrets (names only, never values)
| Name | Purpose | Where it lives |
|---|---|---|
| `SESSION_SECRET` | Signs login cookies (32+ chars) | `.env` locally |
| `HELIX_WEBHOOK_SECRET` | Shared secret Helix sends in `X-Helix-Signature` | `.env` locally; also set in the Helix webhook config |
| `DATABASE_URL` | Database connection | `.env` locally |
| Seed user passwords | Sandbox logins | `.seed-credentials.txt` locally (gitignored) |

## Helix-sent link (ADR-009)
Helix puts this in the email: `{APP_BASE_URL}/survey?incident=<Incident Number>&key=<unguessable ID>&r=SATISFIED` (and `r=UNSATISFIED`). `APP_BASE_URL` must be an address end users can reach (not localhost) before real use.

Mock Helix demo links (no secrets needed): `/survey?incident=INC-OK-1&key=key-INC-OK-1`. Change the id to test: `INC-OPEN-…` not resolved, `INC-MISSING-…` not found, `INC-NOREQ-…` no requester, `INC-HELIXDOWN-…` Helix down. Wrong `key` gives the generic "not valid" page.

Live Helix (`HELIX_MODE=live`) needs these names in `.env` (values never in the repo or chat): `HELIX_BASE_URL` (https), `HELIX_USERNAME`, `HELIX_PASSWORD` (read-only service account), optional `HELIX_TIMEOUT_MS`, `HELIX_RESOLVED_STATUSES`. Confirm `HELIX_FIELDS` with the Helix admin first.

## Attachments and survey settings (v0.3.0)
- `UPLOAD_DIR` (default `uploads`, gitignored): where files are stored. Must be a private folder on the server, backed up with the database, never served directly. Contains personal data.
- `HELIX_DETAIL_FIELDS` (optional JSON): renames Helix fields for request details, keys `summary, serviceName, requestType, category, priority, assignedAgent, resolvedAt`. Defaults are unverified.
- Admin page: link expiry (1-90 days), max files (0-10), max size (1-20 MB), allowed types, show summary, reasons. Env `SURVEY_EXPIRY_DAYS` is only the starting value until an admin saves.
- After pulling this version run `npx prisma generate` and `npx prisma db push` (adds columns and tables only).

## Roles and users (v0.4.0)
- After pulling: `npx prisma generate` and `npx prisma db push` (adds one column).
- Admin page: change a user's role, group (Support Group Manager) or agent name (Support Agent). Agent name must equal the Helix assigned-agent text exactly. Users cannot edit themselves; at least one active System Administrator must remain.
- New users and password resets are not built yet: add users through `prisma/seed.ts` for now. The seed resets the password of every seeded user and rewrites `.seed-credentials.txt`.
- Demo logins (sandbox only): `sdm@example.test`, `agent@example.test`; passwords are in `.seed-credentials.txt`.

## Lifecycle job and reminders (v0.5.0)
- After pulling: stop the dev server, then `npx prisma generate` and `npx prisma db push` (adds columns and one table only).
- Job: `POST /api/jobs/run` expires overdue surveys and sends reminders. Safe to run often (for example hourly). Admin page has a "Run now" button.
- Scheduler (for example Windows Task Scheduler): set `JOBS_SECRET` (16+ characters, name only here) in `.env`, then call the endpoint with header `X-Jobs-Secret`. Without `JOBS_SECRET` only a signed-in admin can run it.
- `REMINDER_MODE`: `off` (default) sends nothing. Reminders also need to be turned on in Admin settings. No live delivery exists yet, so even then the job only reports how many are due.
- Surveys: `/surveys` shows status and history. Admin and Experience Team can cancel or reopen (reason required).

## Opening the dev server by computer name (v0.6.2)
`npm run dev` answers only to `localhost`. If you open it as `http://<computer-name>:3000`, the page's scripts are blocked and sign in breaks. Either use `http://localhost:3000`, or add the computer name to `.env` (host name only, no `http://`, no port) and restart the dev server:
`DEV_ALLOWED_ORIGINS=<computer-name>` (several: comma separated). Dev only; does nothing in production.

## Dashboard and export (v0.6.0)
- After pulling: `npm install` (adds `exceljs`). No database change.
- Admin setting "minimum answers before a score is shown" (default 5) controls when scores appear.
- Excel download audit logs `dashboard.export` with the filters used (no data). The file holds counts, incident numbers, groups, services, categories, agent names and answers; no requester email, no comments. Treat the file as internal data once downloaded.
- Service, category, priority and agent come from Helix detail fields. If they show "(unknown)", set `HELIX_DETAIL_FIELDS` to the right field names.

## Helix webhook (sandbox, older flow)
`POST /api/webhooks/helix` with header `X-Helix-Signature` and JSON `{ "incidentId", "supportGroup", "requesterEmail" }`. Returns the survey links.

## Mock behaviour
An incident id containing `FAIL` makes the mock BWF fail, to test the retry path.

## Cloud Run pilot (v0.7.0, untested)
Mock Helix and BWF, fake data only. **Do not load real requester emails or comments until hosting, access and retention are approved.**
One-time setup (you or the cloud admin): GCP project, Artifact Registry repo, Cloud SQL PostgreSQL instance and database, a private Cloud Storage bucket (no public access), and a service account with Cloud SQL Client, Storage Object Admin on that bucket only, and Secret Manager Secret Accessor.
Secrets (names only; create them in Secret Manager): `survey-database-url`, `survey-session-secret`, `survey-helix-webhook-secret`, `survey-jobs-secret`. Retrieve with `gcloud secrets versions access latest --secret=<name>`.
Deploy: `scripts/deploy-pilot.ps1` (parameters at the top of the file). It builds the image, runs the database push as a job, then deploys the service. Same image for prod later (`-Service survey-prod`), after the pilot is checked.
Env set by the script: `HELIX_MODE=mock`, `BWF_MODE=mock`, `STORAGE_BACKEND=gcs`, `GCS_BUCKET`, `APP_BASE_URL` (must be the service's public address; deploy once, read the URL, then redeploy with it).
After deploy, check by loading `/login` and `/survey?incident=INC-OK-1&key=key-INC-OK-1&r=SATISFIED`, submit one with a file, and confirm the file appears in the bucket.
Scheduler: create a Cloud Scheduler job that POSTs `<url>/api/jobs/run` with header `X-Jobs-Secret` (value from `survey-jobs-secret`), for example hourly.
**First admin (v0.7.1).** There is no sign-up screen. Create the first System Administrator with a Cloud Run job that runs `scripts/create-admin.mjs`. The person chooses the password in Cloud Shell and it goes straight into a Secret Manager secret (`survey-admin-password`); it is never printed or logged:
```bash
read -rsp "Admin password (12+ chars): " APW; echo; printf '%s' "$APW" | gcloud secrets create survey-admin-password --data-file=-; unset APW
gcloud run jobs deploy survey-pilot-create-admin --region $R --image $IMAGE --service-account $CSA --set-cloudsql-instances $P:$R:$DB --set-secrets DATABASE_URL=survey-database-url:latest,ADMIN_PASSWORD=survey-admin-password:latest --set-env-vars ADMIN_EMAIL=<email> --command node --args scripts/create-admin.mjs --execute-now --wait
```
Running it again resets the password (use `gcloud secrets versions add`). Other users still come from the admin page roles or `prisma/seed.ts` (sandbox only).
Other gaps: no monitoring or alerts, no backup policy set, and the database push uses `db push` (no migration history).

### Lessons from the first deploy (done through Cloud Shell, because `gcloud` could not be installed on the work PC)
- New Cloud SQL instances default to the Enterprise Plus edition, which rejects `db-f1-micro`. Create with `--edition=ENTERPRISE`.
- Granting roles needs an IAM-admin role. Editor (what the developer has) is not enough, and Editor does not let a service read secrets. An admin had to grant `survey-pilot` the roles `cloudsql.client` and `secretmanager.secretAccessor`.
- Public access also needs an admin (setIamPolicy). Until granted, only signed-in Google users can open the service (test with an identity token: `curl -H "Authorization: Bearer $(gcloud auth print-identity-token)" <url>/login`).
- The database job (`survey-pilot-dbpush`) ran `prisma db push` against Cloud SQL successfully: the schema works on PostgreSQL.
- Database has a public IP (reached through the Cloud SQL connector, password in Secret Manager). Review with security before real data.

### Live Helix on the pilot (2026-12-02)
Service `survey-pilot` runs `HELIX_MODE=live` against the Helix **dev** tenant (`HELIX_BASE_URL` set on the service). Secrets (names only): `survey-helix-username`, `survey-helix-password` (a read-only service account; typed in at the prompt, never in chat or repo). `BWF_MODE` stays `mock` (no live BWF).
Checked through the Cloud Shell proxy with one real dev incident: the survey form loads for the right key; a wrong key gives only "Survey unavailable / not valid or not available". Not yet checked: unresolved incident, incident with no requester, Helix detail fields (`Assigned Group`, summary, service, and so on; still unverified, shown as "(unknown)" if wrong), and a submit against live data.
**PII:** opening a live link stores the incident's requester email in the cloud database. Dev tenant data; still treat as sensitive and get approval before the production Helix.
Change a Helix secret: `gcloud secrets versions add <name> --data-file=-`, then restart: `gcloud run services update survey-pilot --region us-east1 --update-env-vars RESTART=$(date +%s)`.
Roll back to mock: `gcloud run services update survey-pilot --region us-east1 --update-env-vars HELIX_MODE=mock`.

## Open blockers
- Live Helix and BWF endpoints, auth method and field mappings are unknown (#2).
- PostgreSQL is not installed locally.
- Data: use fake data only. Requester emails and comments are personal data.
