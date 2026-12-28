# Openbase — owner workspace pilot

One Node 24 project with two processes. Next.js renders the web app. NestJS verifies Supabase email sessions and uses Prisma with PostgreSQL. Templates create named record collections. Add fields in order only. Stored values are a JSON array aligned to the field definitions. Never reorder or delete definitions without migrating existing data. No employees, payments, checkout, deletion or operational workflows yet.

## Staging setup

1. Create a dedicated Supabase staging project. Run all three migration.sql files in prisma/migrations in ascending order once as database administrator in a fresh database. The role name is cluster-wide. Set a strong random password for platform_runtime securely with psql's interactive password command. Do not give the app an administrator URL. Check grants and RLS after migration.
2. Copy .env.example to .env locally. Supply the runtime PostgreSQL connection with TLS, Supabase project URL and publishable key. Set the Auth site URL and allowed redirect to the web origin. Use exact origins without trailing slashes. Configure email delivery. Never commit passwords or service keys.
3. Run npm ci, npm test and npm run build. In separate terminals run npm run api and PORT=3000 npm run web. Open http://localhost:3000. API health is /health. Tests use ephemeral PGlite and require no account.
4. Deploy the Dockerfile twice as separate web and API services. Use npm run api for API and npm run web for web. Each service needs its own PORT from the host. Both need SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Only API needs DATABASE_URL and WEB_ORIGIN. Only web needs API_URL. Set HTTPS origins, update Auth redirects and redeploy. Never expose the database URL to the web service.
5. Sign in with two separate test accounts. Create a gym and a cafe, add fields and records, reload and verify persistence. Test direct cross-account reads and writes with each account's bearer token, including forged IDs and expired sessions. Test sign-out, email delivery, missing configuration, duplicate fields and simultaneous writes.

## Before real customer data

Review signup abuse controls, request limits, workspace quotas, audit logging, authorization and database grants. Verify backups with a restore drill. Define retention, export and removal procedures, privacy terms and incident response. Add monitoring, readiness checks, migrations for future schema changes and rollback procedures. Run dependency audit, CI and a browser test against staging before release. Record lists show the latest 100 entries. Use synthetic data until these gates pass.

## Browser-only preview
Without SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY or API_URL, the web application displays account screens with submissions disabled. Choose Open local demo for the browser-only setup wizard. Run npm ci, npm run build and npm run web -- -H 127.0.0.1 -p 3480. Visit http://127.0.0.1:3480. Browser data stays on this origin and does not sync to cloud. Do not use this mode for real customer data. Run node tests/browser.mjs with Chrome installed for a disposable browser smoke test.

## Registration and dashboard design for version 1

New owners use a single workspace. The picker remains available for existing multi-workspace accounts. Existing databases with migrations 001 and 002 need 003_setup before the API is restarted. Preview data on an existing origin is preserved. Use a fresh browser profile to test first registration.

1. Verify the owner through Supabase. Collect name and optional phone. Keep email links available and let Supabase handle passwords if offered.
2. Register one business inside Openbase. Collect name, country and currency with optional logo, address and contact details.
3. Choose Gym, Café, Education, Retail, Garage, Salon, Perfume shop or Custom. Suggest features by category. Confirm before replacing manual choices.
4. Select at least one available feature or custom collection. Each feature creates a dashboard section. Overview and Settings are always present.
5. Optionally customize actions and fields. For example, ZARQ can enable viewing and adding fragrances, disable editing and add a Bottle size (ml) field. Editing requires viewing. Offer only implemented actions.
6. Review and confirm. Open the branded Overview with selected sections, actual record counts and allowed actions. Returning owners go directly here without a picker. Save each step and resume incomplete registrations. On lookup failure offer Retry.

### Implementation decisions

- Keep Workspace as the business boundary. Use an owner profile keyed by verified user ID with draft, revision and primary workspace reference. Keep the schema flexible for future multiple businesses. Workspace stores details and feature settings. Settings changes compare the original module list before saving.
- Share a catalog of stable feature and action IDs, category suggestions, defaults and dependencies between web and API. Save a copy of selections so default changes do not affect existing owners.
- GET /onboarding returns progress or the dashboard destination. PUT /onboarding/draft saves validated steps. POST /onboarding/complete locks the profile, checks the revision and creates workspace, collections and primary reference in one transaction. Repeat submissions return the existing workspace. The direct POST /spaces creation path has been retired.
- Apply owner isolation to new tables. Enforce feature and action settings in the API on every read and write. Settings can disable and restore sections without deleting records. Preserve module storage keys and append fields only because record values are positional.
- Map a single existing workspace directly to the dashboard. Preserve current access for existing multi-workspace owners pending a separate decision. Keep demo data separate.

### Acceptance tests

Verify interrupted setup, Back, category changes, double submission, direct login, mobile navigation, owner isolation, rejected edits when disabled, restoration of hidden records and migration of existing accounts. Test on staging before release.

## Feature catalog

Registration and Customize use the same catalog in apps/api/src/catalog.ts. Core sections are optional for all businesses. Industry suggestions follow the selected category, with additional choices under Browse other industry tools. Custom sections use unique names and owner-defined fields. Existing field lists are preserved.

The Functions step lets owners disable supported calculations independently of adding and editing records. Results are calculated from each row when viewed. Missing inputs show a dash. Decant profit deducts proportional bottle cost and packaging only. Stock alerts are shown in the table, with no external notifications. Sales, bills, attendance and scheduling are manual records. They do not move inventory, process payments or reserve external calendars.


## Account testing

With no environment file, open http://localhost:3480 for the account preview or http://localhost:3480/?demo=1 for local records. Demo mode accepts no credentials and sends no email. Exiting the demo retains browser records.

For an isolated local Supabase installation, use its loopback origin and sb_publishable_ key, apply migrations 001 through 003 once in order to a fresh database, set a password for platform_runtime and use that role for DATABASE_URL. Keep credentials in the ignored .env. Use API_URL=http://localhost:4000, WEB_ORIGIN=http://localhost:3480 and PORT=4000. Enable email confirmation and allow both http://localhost:3480/ and http://localhost:3480/?recovery=1 as redirect destinations. Use a local mail catcher for test links. Launch npm run api and npm run web -- -H 127.0.0.1 -p 3480 separately after building.

Test signup, email confirmation, password login, resend, magic link, recovery, password change and sign-out with disposable accounts. Verify that a second owner cannot access the first owner's business. npm test uses simulated auth responses and an ephemeral database. It does not replace integration testing.

## Phase 5 local workflows

Open Overview in the local demo. Enable editing for the source collection and add a sample record first. Use the dashboard action to run the workflow. Manual record edits do not run workflows.

| Category | Source | Action |
| --- | --- | --- |
| Perfume shop | Bottle stock | Sell a decant, increase used ml and calculate proportional liquid cost plus packaging |
| Retail and Café | Products | Sell whole units using the stored price and entered unit cost |
| Gym | Members | Extend renewal date and reactivate membership |
| Education | Student fees | Apply a payment within the outstanding balance |
| Custom | Invoices | Apply an invoice payment |
| Garage | Repairs | Progress from Pending to Inspection, In repair and Completed |
| Salon | Stylist schedule | Schedule an existing entry and check for overlapping times |

Sales create a linked order when Orders and Add are enabled. Use Workflow history to reverse the latest unchanged operation for a record. Reversing a linked sale requires editing access to Orders. Monthly workflow totals cover only confirmed, unreversed actions and exclude unrelated manual records. Stock warnings use the last active sale threshold for each item.

These actions use browser storage, do not charge customers and are unavailable in cloud mode. Use a single tab and sample data. A future server implementation needs database transactions, idempotency and owner checks before multi-user use.

## Phase 6 local team preview

Open Team & access in the local demo. Add a sample employee, select a preset and adjust View, Add and Edit per collection. Viewer starts with read access, Staff adds creation and Manager adds editing. The business settings cap those grants. Newly added collections start hidden for existing employees. Workflow access is a separate choice that includes workflow totals and history. It requires editing the source and adding to Orders when linked orders are enabled.

Preview changes affect the current browser's demo records. Return to owner restores the owner interface. Reloading also returns to the owner. Deactivating an employee blocks their preview and preserves their settings. Team entries are separate from Staff records. This simulation provides no authentication or security boundary. Server-side memberships, identity verification and authorization are still needed before real employee use.

Run npm test for the local collection matrix, calculated fields, industry workflows, account simulations and database isolation checks. The matrix exercises each category's recommended tools plus every core collection and a custom example. Browser testing is separate.

## Phase 7 local financial reports

Open Financial reports in the owner demo. Filter by inclusive local dates and export the full filtered transaction list as CSV or print the report. Other income and Expenses are optional core collections. Use dated entries with positive amounts and enter each receipt or expense once.

The report sums unreversed workflow receipts, Membership payments and Other income. It subtracts direct costs saved with sales and dated Expenses. Net margin divides that result by recorded income. Balances are current invoice and student fee amounts outstanding, independent of the selected dates. Manual orders, counter sales, dated café bills and service history have no payment confirmation and appear separately. Earlier café bills need a Date field and value to appear. Linked orders are skipped to prevent duplicate sales. Only enabled collections contribute. Currency is displayed using the business setting, with two decimal places and no conversion. This is a management summary of recorded entries, not an audited profit statement.

## Phase 8 local notifications

Notifications is an in-app inbox for the local demo. It checks visible collections after record changes, on focus and every minute while open. Use New reminder for personal dates, Tomorrow to snooze an alert until the next local day, and Later to review scheduled reminders. Preferences and read states are separate for each business and employee preview. Personal reminders do not send messages or run in the background.

Alert settings default to seven days ahead, five units and ten ml. Explicit reorder levels take precedence, followed by the latest unreversed sale threshold. Open kitchen orders, repairs awaiting inspection, upcoming bookings, salon schedules, membership renewals, invoice balances and student fees have built-in rules. Add a date field named Due date for custom deadlines. A blank paid amount is treated as zero. Resolved record alerts disappear automatically.

## Phase 9 local subscription preview

Open Subscription as the demo owner. Existing demos have no plan until the owner opts in. The sample Starter, Growth and Business tiers allow 5/12/20 enabled collections and 2/8/25 active employees respectively. The owner is excluded. The separate storage cap of 20 collections includes hidden collections. Sample monthly prices are LKR 0, 1500 and 3500. Annual pricing uses ten monthly payments. Demo price edits affect only the current business.

Plan selection is immediate. Cancelling renewal schedules Starter at the period boundary. Resume before then to undo it. A one-time Business trial returns to Starter after 14 days. Expiry is calculated from the local date on use. Going over limits preserves existing data and access but blocks further increases. Upcoming plan dates appear in owner notifications.

The preview collects no payment data and makes no charges. Production requires server-controlled pricing, authorization, entitlements and verified payment events.
