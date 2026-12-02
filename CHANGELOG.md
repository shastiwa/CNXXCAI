# Changelog

## 0.7.1 (pilot deployed, first-admin script)
- Added `scripts/create-admin.mjs`: creates or resets one System Administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters, never printed, written to the audit log). Needed because the app has no sign-up screen and a new database has no users. Tests: 167 total (6 new in `create-admin.test.ts`); mutation-checked (short passwords allowed makes a test fail).
- Deployed the pilot to Cloud Run (see OPERATIONS.md). Verified: the Docker image builds, `prisma db push` runs on real PostgreSQL, the service starts with secrets from Secret Manager, `/login` and a mock survey page return 200.
- Switched the pilot to live Helix (dev tenant) with secrets in Secret Manager. Verified with a real dev incident: correct key opens the form, wrong key is refused.
- Verified: admin sign-in through the proxy.
- Still not verified: public access (needs an admin), file upload to the bucket, the hourly job, live detail fields, unresolved-incident and no-requester cases.

## 0.7.0 (cloud-ready, not yet deployed)
- Added: attachments go through a store (`src/services/storage.ts`). `STORAGE_BACKEND=local` (default, unchanged) keeps files in `UPLOAD_DIR`; `STORAGE_BACKEND=gcs` with `GCS_BUCKET` keeps them in a private Cloud Storage bucket, using the Cloud Run service account (no key file). Needed because a Cloud Run disk is wiped on restart. New dependency `@google-cloud/storage`.
- Added: PostgreSQL build. `scripts/make-pg-schema.mjs` writes `prisma/schema.postgres.prisma` (gitignored) from `schema.prisma`, so dev and tests stay on SQLite and there is one schema to edit.
- Added: `Dockerfile`, `.dockerignore`, `scripts/deploy-pilot.ps1` (pilot Cloud Run service plus a database-push job). Mock Helix and BWF only.
- Tests: 161 total (4 new in `storage.test.ts`). Mutation-checked: removing the `GCS_BUCKET` rule makes the test fail.
- Checked: lint, build, all tests, the built app answers `/login` and a mock survey link.
- **Not verified:** the Docker build, the PostgreSQL schema against a real PostgreSQL (it only passes `prisma validate`), the Cloud Storage code against a real bucket, and the deploy script. No Docker, gcloud or PostgreSQL on this machine.

## 0.6.4 (survey works without JavaScript)
- Fixed: submitting the survey before the page's scripts had loaded (slow connection or VPN, or scripts blocked) sent a plain form post and showed raw `{"error":"Request body must be JSON"}`. The survey form now works either way. The Satisfied and Unsatisfied tiles are real radio buttons, the Unsatisfied-only fields (reason, call back, files) are shown by CSS, and the form posts as multipart to `/api/survey/submit?plain=1`. A plain post answers with a redirect: to the thank-you page, or back to the survey with a short code (`check`, `large`, `gone`, `failed`) that shows a fixed message. A crafted link cannot show chosen text. A plain Satisfied answer drops any reason, call back and files that the hidden fields still held.
- Fixed: the plain-post and sign-in redirects were built from the server's own host name, so someone who opened the app by computer name or a public address was sent to `localhost`. Redirects are now relative paths (`seeOther` in `src/lib/redirect.ts`), which the browser resolves against the address it used. This also corrects the 0.6.2 sign-in redirect.
- JavaScript submit is unchanged (JSON or multipart, JSON replies).
- Tests: 157 total (8 new in `survey-plain.test.ts`; sign-in tests now require a relative Location). Mutation-checked: plain flag ignored, hidden files kept on Satisfied, any value used for the way back, wrong failure code, size check removed, JSON returned to a plain post, absolute redirect restored. All caught.
- Checked live: plain bad post redirects (303) with the right code from both `localhost` and the machine name; error banner shows; tile click shows the Unsatisfied fields.
- Not verified: a real browser with JavaScript blocked, submitting a real answer through the plain path, and the cause of the failure you saw (my best explanation is a click before the scripts finished loading; I could not see your network capture).

## 0.6.3 (chart fix)
- Fixed: a dashboard chart with exactly 2 periods labelled the first period twice, which made React log "two children with the same key" in the browser console. Axis labels now come from `labelIndexes` (`src/lib/chart.ts`), de-duplicated for any number of points. The chart itself drew correctly.
- Tests: 150 total (1 new). The duplicate was reintroduced on purpose and the test caught it.

## 0.6.2 (sign-in fix)
- Fixed: signing in when the page's JavaScript had not loaded showed raw `{"error":"Invalid input"}`. The form was already built to post without JavaScript, but the sign-in route only accepted JSON. It now also accepts a plain form post and answers with a redirect (to the page, or back to the sign-in page with an error), keeping the safe-redirect rule. JSON sign-in is unchanged.
- Cause of the JavaScript not loading: opening the dev server by computer name (for example `http://my-pc:3000`) instead of `localhost`. Next.js dev mode blocks other host names unless they are listed. New optional env `DEV_ALLOWED_ORIGINS` (comma separated host names, no port) feeds `allowedDevOrigins` in `next.config.ts`. Only affects `npm run dev`.
- Tests: 149 total (5 new in `login-form.test.ts`). Mutation-checked: form posts not recognised, open redirect after sign in, unsafe next echoed back, JSON returned to a form, deactivated user allowed. All caught.
- Not verified: the dev-origin setting itself in a browser (needs a dev server restart with the variable set).

## 0.6.1 (visual refresh)
- Changed: new look across the app. Soft tinted light theme (blue-grey page, pale blue-white cards, no pure white), indigo accent, softer cards, a sticky top bar with the current page highlighted, a landing page and sign-in page with the brand mark, colour-coded status pills (Responded, Pending, Viewed, Expired, Cancelled, Satisfied, Unsatisfied, Created, Failed) that always carry the word, pill filters on the Surveys page, accent bars on dashboard cards, tidier tables and forms, focus rings, and dark mode that follows the device setting.
- Changed: the survey page is phone-first, with two large Satisfied and Unsatisfied tiles with icons, and a full-width submit button. The thank-you page has a tick.
- Fixed: on a phone the request details box on the survey page had large gaps (label width became label height). This was in the earlier layout too.
- No logic, data or permission changes. Colours and styles are in `src/app/globals.css`; the pill is `src/app/Badge.tsx`.
- Checked in the browser (signed in as admin): sign-in, dashboard, Surveys, survey page at phone width, dark mode on Surveys and dashboard. Not checked: Responses, Cases, Admin and landing page in the browser; heatmap colours in dark mode; a real phone; high-contrast mode.

## 0.6.0 (Phase 1b: dashboard analytics and Excel export)
- Added: new Dashboard with KPI cards (surveys, responses, response rate, satisfied %, unsatisfied %, still open, expired, cancelled, average hours to answer, cases not yet in BWF, minutes lost), trend charts (day, week, month, quarter, year), breakdowns by support group, service, category and agent, and a support group by service heatmap.
- Added: filters (survey date range, group, service, category, priority, agent). Filters narrow the viewer's own data; they can never widen it. Bad filters give 400 (API) or a notice (page). `GET /api/dashboard/analytics`.
- Added: Excel download of the current view (`GET /api/dashboard/export`): 8 sheets, no requester email and no comments, audit logged. System Administrator, Experience Team, Service Delivery Manager, Support Group Manager and Read-only Management only; Support Agents see numbers on screen only (ADR-020).
- Added: admin setting "minimum answers before a score is shown" (default 5). Below it a group, agent, service, category or heatmap cell shows the count but no percentage, so a few answers cannot rank a person or team.
- Changed: an incident counts once on the dashboard, by its latest survey. "Surveys" replaces "Invites sent" (see limits). The old `/api/dashboard/metrics` is unchanged.
- Fixed while testing: an impossible date such as 2026-13-40 caused a 500 instead of 400; Excel header cells built from Helix service names were not protected against formulas.
- Added dependency: `exceljs`.
- Tests: 144 total (19 new incl. route rows). Mutation-checked: scope, replaced surveys, minimum threshold, date range, unknown values, expired-by-date, formula protection (cells and headers), week start, export roles, heatmap minimum, agent list, date validation, empty average. All caught.
- Checked in the running app on real dev data: page, API, bad filter (400), Excel download (8 sheets, no email), signed-out export (401), charts and tables on screen.
- Not verified: coloured heatmap cells in a browser (dev data has no cell with 5+ answers; the colouring is not unit tested), Excel opened in desktop Excel, dark mode, very large data (reads at most 20,000 surveys and says so).
- Not built: PDF export, scheduled reports, notifications (later phases).
- Limits to read before trusting the numbers: in the Helix-sent link flow a survey is only created when the requester first clicks, so "Surveys" and "Response rate" leave out people who never clicked. Average time to answer runs from survey creation (or send time), not from the Helix resolution time. Service, category, priority and agent are only as good as the Helix detail field names (`HELIX_DETAIL_FIELDS`); on the dev tenant Service came back empty, so everything shows as "(unknown)".

## 0.5.0 (Phase 2a: lifecycle and reminders)
- Added: survey statuses PENDING, SENT, VIEWED, RESPONDED, EXPIRED, CANCELLED with a history row for every change (`SurveyStatusEvent`). Moves are checked against one rule table and cannot be won twice by two requests at once (ADR-017). SENT means "handed to Helix" (webhook flow). VIEWED is the first open of the survey page.
- Added: Cancel and Reopen on a new **Surveys** page (System Administrator and Experience Team), each needing a reason and audit logged. Reopening an answered survey makes a new survey and keeps the old answer; the incident's Helix link then opens the new one. Reopening an expired or cancelled survey reuses it with a new expiry. Admin setting limits reopens per incident (default 1) (ADR-018).
- Added: lifecycle job (`POST /api/jobs/run`, also a "Run now" button on Admin): expires overdue surveys and sends reminders. Runs safely at any frequency. Scheduler access uses the optional `JOBS_SECRET` header; a wrong secret is refused and never falls back to login.
- Added: reminders with admin settings (on or off, days between, maximum). **No delivery method exists yet** (`REMINDER_MODE=off`): the job only reports how many are due and counts nothing. `mock` mode is for tests. Real delivery needs an email or Helix notification method.
- Changed: the dashboard counts an incident once, by its latest survey (a reopened survey replaces the old one in the numbers; old answers stay in Responses).
- Changed (additive DB only): `SurveyInvite` gets 6 columns; new table `SurveyStatusEvent`. Old surveys have no history rows before this version.
- Tests: 125 total (22 new, plus 4 route rows in the role matrix). Mutation-checked: transition rules, cancelled-survey block, reminder maximum, reopen limit, dashboard double count, failed-send accounting, staff-name hiding, the save-time status check (needed a new race test first), Helix link move, reminder eligibility, job secret.
- Checked in the running app (mock mode): open, view, cancel (short reason 400), reopen, answer, reopen again (second refused 409), job as admin (200), as Experience Team (403), wrong secret (401), Surveys page signed out redirects.
- Not verified: the Surveys page and its buttons in a browser (HTML and API only), a real scheduler calling the job.
- Limits: email scanners that open links can mark a survey VIEWED. In the Helix-sent link flow a survey only exists after the first click, so reminders reach only people who opened the survey and did not answer, plus surveys made by the webhook.

## 0.4.0 (roles)
- Added: two roles, **Service Delivery Manager** and **Support Agent**. The other four keep their enum names and get display names: Admin = System Administrator, Support Group = Support Group Manager, CIO = Read-only Management (ADR-016). Experience Team is unchanged.
- Added: `User.agentName` (one optional column). A Support Agent sees only surveys whose Helix assigned agent equals this text exactly.
- Added: `src/lib/roles.ts`, the one place for who may do what. Routes, pages and the menu use it, replacing scattered role checks.
- Changed (safer): data scoping now fails closed. A role with no rule, a group manager with no group, or an agent with no name sees nothing. Before, only SUPPORT_GROUP was scoped and any other role saw everything.
- Added: Admin page can change an existing user's role, group, agent name and active flag (`PUT /api/admin/users/[id]`), with a confirm step and audit log. An admin cannot edit themselves; the last active admin cannot be removed. Creating users and password reset are not built yet.
- Seed adds `sdm@example.test` and `agent@example.test` (agent name "Test Agent", matches the mock Helix agent). Running the seed resets passwords of all seeded users, as before.
- Tests: 103 total (21 new, including every role against every route). Ten deliberate breaks of the rules were all caught; one needed a better test first (blank agent name).
- Checked in the running app: sign in as each role; Agent sees only their survey, no email, no file access (403); SDM sees all, can open files, no cases or admin; non-admin edit refused (403); self-edit refused (400).
- Not verified: the Users table on the Admin page in a browser (only its HTML and the API were checked).
- Limits: an agent only sees surveys created after v0.3.0 and only if Helix returns an agent (older surveys have none). Agent name matching is exact text. Support Agents get no attachments, by choice (personal data); easy to change in `roles.ts`.

## 0.3.0 (Phase 1a: survey experience)
- Added: 7 dissatisfaction reasons, editable by an admin (Admin page). Removed reasons are turned off, not deleted. A reason must be on the list (ADR-013).
- Added: attachments on an Unsatisfied answer. Limits and allowed types are admin settings. Checks: count, size, extension, and file content must match the extension. Files are stored in `UPLOAD_DIR` under random names; staff download them through `/api/attachments/[id]` (group users: own group only; CIO: never) (ADR-014).
- Added: the survey page shows request details (ID, summary, service, group, resolution date) and a positive-feedback prompt on Satisfied. Mobile layout.
- Added: request details are read from Helix in a second, best-effort call, so a wrong field name can never break the survey link (ADR-015). Field names can be changed with `HELIX_DETAIL_FIELDS`.
- Added: admin settings (`/api/admin/settings`): link expiry days, file limits, show or hide the summary. Audit logged.
- Changed (additive DB only): `SurveyInvite` has 7 new optional columns; new tables `SurveyAttachment` and `SurveyReason`. Existing data kept; `db push` asked for no data loss.
- Changed: old reason wording ("Took too long" etc.) is no longer accepted on submit. Old responses keep their text. Three test files updated for this.
- Tests: 82 total (26 new). Mutation-checked: content check, size limit, orphan file cleanup, reason check, group scope on files, CIO block.
- Checked in the running app (mock mode): survey page, real PNG upload (201), `.exe` refused (400), second submit refused (409), download without login refused (401).
- Not verified: the Helix detail field names against real Helix (placeholders; ADR-011 list), the page in a real phone, a signed-in download in the browser, virus scanning of files (not built).
- Not done on purpose: files on a Satisfied answer; several reasons per answer; no-JavaScript form fallback.
- Risk to decide: the summary is Helix free text and the link key is the guessable Incident Number (ADR-012). Anyone who knows an incident number can read its summary. Turn it off in Admin if that is a concern.

## 0.2.1
- Verified against the real Helix dev tenant (REST host `solvnow-dev-restapi`, not the portal host): login, incident lookup, resolved status and requester check passed for one test incident, and a survey was created.
- Changed: link key is the Incident Number (ADR-012). Guessable, accepted by the user.
- Added: server log line when a Helix lookup fails (status code or network reason only).
- Lesson: the portal host returned 404 for `/api/jwt/login`; earlier "works" signs were mock-mode calls. Check latency and the log, not just the page.
- Not verified: `Assigned Group` value, a wrong-key and unresolved-incident check against real Helix, live BWF (still mock; keep `BWF_MODE=mock`).

## 0.2.0
- Added: Helix-sent survey link. `/survey?incident=&key=&r=` asks Helix (read-only) whether the incident exists, the key matches, it is resolved and has a requester, then creates one survey per incident (ADR-009, ADR-010).
- Added: live Helix REST connector (JWT login, token reuse, one re-login, https required, query-safe incident ids, error bodies never leaked). Tested against a fake Helix server only.
- Added: `IncidentLink` table (additive; existing data kept). Mock Helix demo ids (`INC-OPEN-…` etc.).
- Tests: 56 total. Mutation-checked: key check, resolved check, injection guard.
- Not verified: any real Helix. `HELIX_FIELDS` names are unverified defaults (ADR-011). BWF case creation is still mock. No rate limit on the new entry page.
- Not done on purpose: `--accept-data-loss` on the database; a unique column on `SurveyInvite`.

## 0.1.3
- Added: **Responses** page and `GET /api/responses`. Lists every survey with the answer, minutes lost, reason, call back choice, comments and linked case. Filter by Satisfied / Unsatisfied. Support groups see only their own group; requester email is shown only to Admin and Experience Team (PII). 5 tests, mutation-checked.
- Not verified: the page as a signed-in user in a browser (only signed-out redirect and API 401 were checked).

## 0.1.2
- Fixed: survey submit and the Helix webhook returned 500 "Internal error" for a non-JSON body (for example a form post when the page's JavaScript is blocked). They now return 400. Added `tests/api-body.test.ts` and confirmed it fails with the old behaviour.
- Changed: login and survey forms use `method="post"`, so credentials and comments never go into the URL or server logs if JavaScript fails.
- Known limit: with JavaScript blocked (for example by a browser extension) the forms still do not work. A no-JavaScript fallback is not built.
- Folder renamed from "Survey Manegment" to "Survey Management".

## 0.1.1
- Fixed: sign in always failed with "Invalid input". The form sends `next: null` when the URL has no `?next=`, and the login check rejected null. Why it was missed: earlier checks called the API without `next`. Added `tests/login.test.ts` (4 tests) and confirmed it fails with the bug.

## 0.1.0 (Phase 0 sandbox)
- Added survey invite webhook, survey page and submit API, with expiry and one-response-per-invite.
- Added closed-loop recovery cases with mock BWF, FAILED state and retry (ADR-004).
- Added login, role checks, immediate revocation, audit log (ADR-006).
- Added dashboard with group scoping, cases queue and admin page.
- Added 18 unit tests. Scoping test checked by breaking the fix and confirming failure.
- Docs: architecture, decisions, roadmap, operations.
- Not done on purpose: live connectors, email sending, rate limiting, PostgreSQL (see ROADMAP.md).
- Drift check: `docs/ARCHITECTURE.md` says "middleware"; Next.js 16 calls it `proxy` (`src/proxy.ts`). Updated.
