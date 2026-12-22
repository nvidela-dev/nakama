# Development and verification

The first application slice implements Clerk integration, project capture, per-project owner/member access, and recipient-specific invitations. It is connected locally to dedicated Clerk and Neon development resources, but not deployed. Both guided flows, saved answers, progress, and revision history are also implemented. Comments and export remain subsequent work.

## Run locally

Use Node 22 or newer and npm. From the repository root:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Without keys, the public harbor page works and private pages redirect home. This is not a guest authentication mode. Add the Clerk publishable/secret keys to the local environment file, and configure the listed sign-in/sign-up paths. Never commit keys or paste them into an issue. Use a dedicated Clerk development application; the implementation does not enable Organizations.

Set `DATABASE_URL` to an isolated Neon development database's pooled connection and `DATABASE_URL_UNPOOLED` to its direct connection. Then explicitly run:

```sh
npm run db:migrate
```

The migration runner uses a transaction, advisory lock, and migration checksums. It fails if an applied file changes. Application builds never run migrations. Verify the target database independently before running; preview/production credentials must be separate. There is no cloud setup, migration, or deployment performed merely by installing dependencies.

## What to verify

```sh
npm test
npm run typecheck
npm run build
```

Service tests execute actual SQL and transactions in PGlite, a local Postgres-compatible engine. They cover overlapping project memberships, owner-only operations, verified-email invitations, token hashing, repeat acceptance, replacement/revocation/expiry, removed members, and atomic creation rollback. This is useful SQL/access evidence, not a substitute for Neon network/runtime and concurrent-session verification.

Before enabling a real environment, test the whole browser journey with two Clerk users: capture/reload, invite the second verified email, open the link while signed out, sign in, accept, reload, revoke a pending invitation, and remove an existing member. Check direct project URLs as a third user. Confirm no private content is rendered or cached for a non-member. The initial PR used local SQL tests; the follow-up development-verification PR adds a passing real Clerk/Neon browser journey.

The public landing page was checked in Chrome at 1440px and 390px, with no JavaScript page errors or mobile overflow. Protected pages fail closed without configured identity. The core authenticated journey has now been checked against development services; broader production-readiness checks remain.

## Invitation implementation

Owner creates a 7-day link for one email, shares it manually, and can revoke it. A replacement revokes the old unused link. Only a verified matching Clerk email can accept. No email service is configured or automatic email sent.

Tokens are random 256-bit values; only their SHA-256 hashes are stored. Links carry the secret in the URL fragment, so it is not sent as an HTTP path/query or referrer. Acceptance uses a POST Server Action. The sign-in modal keeps the fragment in place; after sign-in the form reads and removes it from browser history. If the page is reloaded after that, reopen the original link. Never log action bodies or capture invitation screens in public artifacts.

Roster display names come from Clerk. Nakama refreshes a member’s label when they next open Projects or their project workspace. The verified Clerk public name or username supplies the label, with “Crew member” as the fallback. Older profile timestamps cannot overwrite newer names. Recorded activity and comment attribution retain the original name. Ownership transfer, self-service account deletion, broader audit history, production abuse controls, and invitation email delivery are not implemented. Owner-only project editing and confirmed whole-project deletion are implemented; see below. The owner cannot be removed through the current member-removal operation.

## Guided-flow slice

Apply migration 002 explicitly after 001. Projects choose one versioned flow; switching is deliberately rejected rather than losing answers. Capture data becomes the first two answers with its original author/time. An answered edit to the name/description updates the project header; drafts do not rename it.

Question nodes count toward answered progress; activity/outcome nodes do not. Skipped and blocked states require a reason, and an honest unknown or a negative finding can be answered. Saving a direction can park/resume a project; the creative finishing choice can mark it finished enough. The last explicitly answered direction remains in effect when its draft is later edited.

Writes serialize per project and compare the node revision. A conflict returns the authorized current answer and retains the local draft until the member explicitly reconciles. Earlier edits flag dependent nodes/later stages for review without clearing answers. Stage reviews compare a project content revision to reject stale reviews and retain immutable rationale history. Answer history records human attribution; no AI writes exist.

The read-only `/preview` route uses fixed illustrative data only and has no save operation or access to project records. It lets anyone inspect stages and question guidance without authentication, while private services retain their normal checks. Chrome checks cover five stages, branching questions, question/back navigation, and a 390px layout with reduced motion. Eleven service/template tests pass. Authenticated UI persistence and two-person conflicts have also been verified against real Clerk/Neon development services. Unsaved forms warn on links and full-page exit; browser history navigation is not a draft-storage feature. Save a draft before navigating away.

## Dedicated development environment — 2026-10-22

Created with explicit user authorization:

- Clerk application: **Nakama Development**, development instance only, linked to this repository through the Clerk CLI.
- Neon project: **nakama-development**, São Paulo region; branch **codex-guided-flows** contains migrations 001 and 002. The default **development** branch remains an empty baseline. Compute is limited to 0.25 CU; account-managed suspension defaults are retained.
- Local credentials are in ignored `.env.local` with owner-only file permissions. No GitHub Actions secrets, production instance, or Vercel deployment has been configured.
- Three dedicated test identities (owner, friend, outsider) and clearly marked `E2E radio play` projects exercise access boundaries. They contain synthetic data only. Tests intentionally leave these development fixtures for inspection.

Run the app on port 3011 and the opt-in browser check in a second terminal:

```sh
npm run dev -- --port 3011
npm run test:e2e
```

The E2E test requires the dedicated test users, development keys, and local Chrome. Override `E2E_BASE_URL` or `E2E_OWNER_EMAIL`, `E2E_FRIEND_EMAIL`, and `E2E_OUTSIDER_EMAIL` when deliberately targeting another test environment. It refuses production Clerk keys. It does not run in ordinary CI, because CI has no service credentials.

The test uses Clerk's official testing helper to establish real development sessions. It verifies signed-out redirects and invitation landing UI, but bypasses the provider's email/password/MFA ceremony; it is not evidence of every sign-up provider flow. It then uses actual browser forms and Server Actions for capture/reload, choosing a flow, creating/accepting invitations, saving/reloading answers, two-person conflict reconciliation, outsider denial, removal, and denial of older unused invitations after removal.

Live verification found and fixed a development Strict Mode effect that read the invitation fragment twice. It also disables Next.js Server Function argument logging because arguments can contain private answers or invitation tokens. Do not enable request-body logging or persist browser session tokens in public test reports. Membership removal revokes pending links for addresses previously used by that member to join; an owner can intentionally create a fresh invitation afterward.

## English and Spanish

The language switch uses a validated Server Action to set an HTTP-only, same-site preference cookie. Next.js refreshes server-rendered text while keeping client forms mounted. The document language and metadata follow the preference. English source strings are translation keys; `src/shared/i18n/es.json` owns Spanish copy. Only display text is translated. In particular, select option values, node IDs, saved names, answers, review rationales, and member names are not rewritten. Revision timestamps use an explicit UTC zone with localized formatting so server/client output agrees.

`tests/i18n.test.ts` checks all flow questions/examples/choices and UI lookup keys for Spanish coverage. `e2e/language.spec.ts` checks switching both ways, reload/navigation persistence, Clerk's embedded sign-in, mobile overflow, preservation of capture/answer drafts and selected decisions, saved content, and translated validation feedback. It uses the same opt-in development-service setup described above.

The first app version was deployed from main on 2026-10-22 at https://nakama-brown-eight.vercel.app. Vercel Production currently uses the same Clerk development instance and Neon branch as development/preview, explicitly requested for the initial launch. This is a public development-backed release, not an isolated production identity/data setup. Production Clerk still needs a custom domain.

## 3D mini-view verification — 2026-10-22

The optional Three.js mini-view is implemented in the shared project journey and public synthetic preview. Local checks passed: 14 existing tests, type checking, and production build. Chrome preview checks cover opening/closing, all 27 creative stage/node links, stage navigation, rotation/reset, reduced-motion layout, and a 390px viewport without document overflow. Spanish and WebGL failure checks use the same synthetic preview. This change does not add persistence or alter authorization queries. Private authenticated draft preservation and real-device GPU/performance measurements remain unverified for this slice. No deployment was performed.

## Project settings — 2026-10-22

Project pages expose Edit project and Delete project to owners. Editing uses saved project metadata and content revision as an optimistic snapshot; changed name/description answers, their history, downstream review flags, and header values commit together. Permanent deletion requires the current exact name and removes all project-dependent records in one transaction. Neither operation needs a migration. SQL tests cover owner/member/outsider permissions, stale edits, projects with and without flows, retained history, complete deletion, old links, unrelated project isolation, and simulated mid-operation failures with rollback. `e2e/project-settings.spec.ts` checks the disposable development-project browser journey.

Validation passed: all 17 local tests, type checking, production build, and the owner-settings Chrome journey against dedicated development services. The browser check covers editing before/after flow selection, persisted guided description, phone overflow, exact-name delete gating, list removal, and denial of the deleted URL. Its disposable projects were deleted, including fixtures left by failed test attempts. This is local/development evidence; live deployment remains unverified.

## Administrator and whitelist — 2026-10-22

Set `NAKAMA_ADMIN_EMAIL` to the designated administrator's exact verified email before using private routes. Do not expose it with a `NEXT_PUBLIC_` prefix or commit personal addresses. Missing configuration denies private admission. Seed the administrator's exact email in the existing Clerk allowlist, with notifications disabled, before enabling the instance `allowlist` restriction. The current administrator and restriction have been configured on the dedicated development instance and the server-only admin setting exists in Vercel's Production, Preview, and Development environments. No new service or migration is required.

`/admin` lists permitted emails and allows exact-email additions/removals. The administrator entry is protected. App admission uses verified emails, precedes all project reads/writes, and is separate from membership. Existing non-whitelisted accounts are denied even if their sessions or project memberships already exist. Removed emails lose future private access without deleting accounts or project history.

All 20 local tests and the production build pass. The opt-in `e2e/admin-whitelist.spec.ts` passed against the dedicated development services: administrator access, an existing non-whitelisted account being denied, adding/removing a disposable test email, non-admin denial of the admin page, no automatic access to an administrator-owned synthetic project, mobile overflow, and Spanish administration. Test additions were removed and the successful test's synthetic project deleted. Other authenticated E2E suites now require their fixture emails to be deliberately allowed first; tests never silently approve existing accounts.

## Main-screen management — 2026-10-22

Project cards offer owner edit/delete dialogs, and the administrator's main sidebar offers exact-email whitelist additions and an expandable removal list. Existing actions handle writes and authorization; whitelist updates revalidate both `/admin` and `/projects`. The membership-scoped project list includes each selected flow's content revision, defaulting to zero without a flow. No schema migration is needed; project-service tests now initialize the same two migrations as the application.

`e2e/main-management.spec.ts` passed against development services: edit metadata for a project with a flow without leaving `/projects`, reopen saved values, close with Escape, manage a disposable whitelist email from the sidebar, hide administration from a non-admin, deny automatic access to the synthetic project, and delete from the card dialog on a phone viewport without overflow. The test's email entry and project were removed. Existing settings/whitelist E2E locators use project-scoped form IDs so multiple card dialogs remain accessible.

## Access-request queue — 2026-10-22

No migration, new service, signup-mode change, or extra environment variable is needed. Existing Clerk credentials support pending waitlist-entry storage. Signup first checks an email against the whitelist; unapproved emails create a deduplicated request with `notify: false`, while approved emails continue to Clerk's normal form. `/access-required` also exposes submission. The administrator can allow/dismiss requests in `/admin` and the main sidebar. Dates represent first submission; emails are unverified until normal signup verification. Historical provider rejections remain in Clerk's dashboard logs and are not imported.

Unit tests cover normalization, validation, deduplication, no automatic admission, admin-only reads/actions, dismissal, approval, and cleanup failure. `e2e/access-requests.spec.ts` checks the public form, provider persistence, duplicate submissions, approval, the actual Clerk signup continuation, disposable allowance removal, and dismissal from the main screen on a phone viewport. It does not complete signup or send email. The local request throttle is bounded and per runtime; a distributed/global anti-abuse guarantee is not claimed.

Validation passed: all 23 local tests and the access-request browser journey against the dedicated development services. The test confirmed deduplication and real provider persistence, then approved/dismissed synthetic requests without creating accounts or sending emails. Disposable requests and allowances from both successful and failed test attempts were removed.

## Comments and activity — 2026-10-22

Migration 003 adds project-scoped comments and activity, a composite selected-flow constraint, and feed indexes. It is additive and does not backfill invented events. Source writes and new activity share a transaction. The feed reads historical answer revisions and stage reviews directly. Whole-project deletion cascades new stores, including stage/node discussions when the selected flow is removed.

Before applying to the shared development branch, migration 003 passed local PGlite tests and ran against a dedicated Neon child of `codex-guided-flows`. A private owner-only consistent JSON backup of existing tables and migration ledger was saved outside the repository. The child branch is limited to 0.25 CU, retains account-managed suspension settings, and expires automatically at 2026-10-22 21:45 UTC. The shared branch's migration ledger was verified before/after apply; all 19 pre-existing projects were preserved.

SQL tests cover scopes, wrong-flow nodes, non-members, cross-project comment IDs, author-only editing, owner moderation, stale revisions, tombstones with no retained bodies, former authors, removed-member denial, safe invitation events, pagination with microsecond timestamps, transaction rollback, and complete project deletion. The opt-in `e2e/collaboration.spec.ts` exercises real two-person discussions and cleans its synthetic project and temporary test-email allowance. Export, AI, real-time subscriptions, and notifications are not included.

Verification passed: 29 local tests and the two-person Chrome collaboration journey using dedicated development identities. The browser check includes language refresh while a stale comment draft remains open, owner moderation, the activity feed, phone overflow, and removed-member denial. Its synthetic project and temporary test allowance were removed. A production build and live release check are performed separately.

## PWA and icons — 2026-10-22

The root layout supplies localized page and social titles/descriptions, application name, Apple web-app metadata, and the dark theme color. Next.js serves the favicon, SVG icon, Apple touch icon, and `/manifest.webmanifest`; `public/icons/` contains 192px and 512px install icons, including maskable support. The manifest is public and contains no project context.

On HTTPS (or localhost), use a supporting browser's install control; on iPhone/iPad use Share → Add to Home Screen. Installation opens Nakama in a standalone window. The app requires a connection and does not register a service worker or store private pages for offline use. Device installation and deployed metadata must be checked after deployment; local build success does not prove either.

Local validation for this slice passed: 29 tests, type checking, production build, and Chrome inspection of the production server's public preview. Chrome confirmed rendered title/social/theme metadata and manifest linkage; the manifest and every favicon/touch/install icon returned HTTP 200 with the expected content type. Manifest standalone display and icon entries were checked, and no service worker registrations were present. The icon was visually inspected. No deployment or physical-device installation was performed.

## Sidebar progress layout — 2026-10-22

Progress now occupies a dedicated panel above the right-hand Members/Activity panel; the flow-name/“Your path” banner is removed. Existing server-authorized sidebar and discussion content pass through layout slots, with no change to data queries or permission checks. Local production build (including TypeScript) passed. Chrome checks on the synthetic public preview verified right-column placement, banner removal, mini-view open/close, stage navigation, and a 390px layout without horizontal overflow; desktop and phone screenshots were inspected. Authenticated project layout and private draft preservation were not re-tested in this slice. Changes remain local pending the user's push instruction.

## Compact question-step cards — 2026-10-22

Step cards now put title/state on the first line and dependency/type beneath, with smaller padding and connector gaps and a 44px minimum target. Narrow screens use one card per row to avoid splitting titles into cramped columns. Production build passed; Chrome's synthetic preview measured desktop cards at about 51px, verified step navigation, and showed no horizontal overflow at 390px. Desktop and mobile card screenshots were inspected; the final mobile-only CSS rule was additionally checked by injecting that exact rule into the built preview. Authenticated venture data was not exercised, and nothing was pushed.

## Ultrawide discussion workspace — 2026-10-22

At 2000px and above, private projects use discussion/project/progress-and-members columns in both densities, including before flow selection. A single discussion instance moves through grid placement; it is not duplicated. The panel sticks within the viewport and its history can scroll while the composer remains in the same panel. Contextual comment queries and writes are unchanged. Production build passed. Authenticated Chrome checks against the existing development environment passed for 2560px column order in both densities, 1440px fallback below project work, comment-draft retention across resizing, one composer, and no overflow at 390px. The check only typed and cleared an unsent draft; no comment was posted. Long-history scrolling and contextual navigation with an unsaved comment were not exercised. Nothing was pushed.

## Vertical stage navigation — 2026-10-22

Overall-stage links now form a vertical rail beside the expanded stage or question editor on desktop, in both densities; mobile keeps the breadcrumb. Production build and Chrome checks passed: vertical alignment and no horizontal overflow at 1024/1440/2560px in both densities, stage navigation, one active-stage highlight, rail visibility in the question editor, and the 390px fallback. The desktop synthetic-preview screenshot was inspected. This slice did not repeat authenticated comment/access tests; all accumulated changes remain local.

## Return to step list after save — 2026-10-22

A confirmed saved revision now clears the dirty state and navigates to the existing stage back-link. Validation/conflict responses keep the editor mounted. Existing journey/language checks were adjusted to expect the stage list and reopen the step to inspect saved content. Production build and all 29 local tests passed. Authenticated Chrome checks against development services verified successful return, persisted content on reopening, validation staying in the editor, stale-revision draft retention, and return after explicit conflict reconciliation. Both disposable synthetic projects were deleted after checks. The full journey/language suites were not rerun; nothing was pushed.

## Members dropdown — 2026-10-22

Members, the invitation form, and pending invitations now use a native disclosure closed by default. The count stays visible and Activity remains independent. Production build passed. Authenticated Chrome checks on development services verified default collapse, keyboard/mouse toggles, preservation of an unsent email across closing/reopening, and no horizontal overflow at 390px. No invitation was created or sent. Existing full invitation E2E suites were not rerun; their selectors now open Members before accessing invitation controls. Nothing was pushed.


## Accumulated workspace improvements — integration check, 2026-10-22

The user authorized pushing the accumulated improvements to main. The final combined build (including TypeScript), all 29 local tests, and diff whitespace validation passed. Browser evidence and its limits for individual changes are recorded above. The full service-backed journey/language/collaboration suites were adjusted for navigation and disclosure behavior but were not rerun as a set. Deployment verification remains separate.

## Stage rail color and progress — 2026-10-22

Stage links now use the existing pink accent and display answered-question counts from the same guidance data as the step cards, plus explicit reviewed/in-progress/not-started and revisit states. Full question counts do not infer stage review. Production build and all 29 tests passed. Chrome synthetic-preview checks verified saved counts, an unreviewed 2/2 stage remaining In progress, the pink selected border in both densities, active-stage synchronization in the editor, and no phone overflow. A desktop screenshot was inspected. This slice did not perform new authenticated saves; prior save/revalidation checks remain documented above. Nothing was pushed.

## Full-width map placement — 2026-10-22

The map now renders above the stage rail/content layout, within the full project-working column. Production build passed. Chrome's synthetic preview verified equal map/work-column width, both rail and substeps below the opened map, original rail position restored on close, and no horizontal overflow with the map open at 390px. The desktop screenshot was inspected. The ordinary editor subtree remains mounted; private draft preservation was not re-exercised in this slice. Nothing was pushed.

## Heading alignment and lighter-green rail — 2026-10-22

The breadcrumb, stage question, and guidance now share a row above the stage rail and substeps; their first items align. The rail is lighter green with a lime selected indicator, superseding pink. Private project headings place the title beside Your projects, with description beneath. Production build passed. Chrome verified first-stage/first-substep top alignment in both densities, the shared heading above, and a 390px layout without overflow; the synthetic desktop screenshot was inspected. An authenticated read-only development check verified title/link alignment at 2560px and wrapping without phone overflow. No project data changed, and nothing was pushed.

## Right-panel vertical alignment — 2026-10-22

The desktop right sidebar now follows the measured offset of the middle content, aligning beneath the shared heading and expanded map with the stage rail/substeps. A ResizeObserver tracks actual wrapping and map sizes; phones retain zero offset. Production build passed. Chrome synthetic-preview checks passed at 1024/1440/2560px in both densities, with the map open/closed, and at 390px without overflow or extra sidebar offset. The desktop screenshot was inspected. No data queries or permissions changed; authenticated operations were not repeated. Nothing was pushed.

## Breadcrumb refinement — 2026-10-22

Breadcrumbs now distinguish ancestor links from a highlighted current location with a semantic ordered path, overview icon, and muted chevrons. Production build passed. Chrome synthetic-preview checks verified stage and question current-location labels, stage/overview ancestor navigation, and no horizontal overflow at 390px; a desktop breadcrumb screenshot was inspected. Existing project routes and authorization are unchanged. Nothing was pushed.

## Monospace typography and heading controls — 2026-10-22

The UI now uses the system monospace stack, including headings and branding, without a Google font import. Stage/question headings include a single compact map toggle and progress wheel; the right panel retains counts/bar. Overview controls remain in their original panel. Production build passed. Chrome verified computed monospace fonts, same-row heading/control alignment, 32px desktop sizing, map toggling, overview controls, and no overflow at 390px. Desktop/phone screenshots were inspected. A final compact-heading margin override was verified by injecting the exact rule into the built page. Authenticated flows were not repeated. Nothing was pushed.

## Approved-person invitation dropdown — 2026-10-22

Members is expanded again. Owner invitation forms now use approved email candidates, excluding addresses belonging to existing members; approval does not require an already-created account. Candidate discovery checks project ownership before reading provider data, and submission rechecks eligibility before the existing invitation write. Non-owners do not receive the list. Production build and all 29 tests passed. Authenticated Chrome checks verified expanded members, a real select control, owner-email exclusion, disabled submission without a selection, and no overflow at 390px. No invitations were created. Journey/collaboration selectors were updated for the select and duplicate-member exclusion; their full suites were not rerun. Newly created invitation acceptance and provider-failure scenarios were not re-exercised. Nothing was pushed.

## Header mesh texture — 2026-10-22

Added a static lime dot pattern behind the header, faded through an SVG wave mask with horizontal/vertical gradients. It has no animation, ignores pointer input, and adds no dependencies. Production build passed; Chrome verified mask delivery, navigation click-through, and no overflow at 390px. Desktop and phone header screenshots were visually inspected. Nothing was pushed.

## Softened mesh and accumulated release check — 2026-10-22

Feathered the SVG wave mask and reduced dot contrast/vertical opacity for a softer header fade. The final combined production build and all 29 tests passed; desktop and 390px header screenshots were inspected, with no phone overflow. The user authorized pushing the pending monospace/heading-controls, approved-person dropdown, and mesh work to main. Live deployment verification remains separate.

## Investigation flow — 2026-10-22

Migration 004 expands the allowed project flow IDs to include `investigation`. The five-stage flow reuses existing membership checks, answers, optimistic revisions, capture-to-header synchronization, comments, reviews, progress, and map rendering. Deliver records a Conclusion/Actionables/Artifact/Combination choice and developed result as answers. Sources are referenced in editable text entries; there are no source-upload records, automatic artifact generation, cross-project links, or spawning operations yet.

All 30 local tests and the production build passed. Tests exercise the migration in PGlite, Investigation capture/rename, evidence and outcome persistence, invalid-choice rejection, and outsider denial. Before applying 004 to the configured shared development database, existing migration checksums were verified and affected flow records plus the prior constraint/ledger were privately backed up outside the repository. Migration 004 applied successfully; comparison verified all 16 pre-existing flow records unchanged. No service was provisioned. The existing release uses this development database; deployment remains a separate check.

Authenticated Chrome verification passed for selecting Investigation, all five stage cards, saving an outcome choice and returning to the step list, persisted outcome after reopening, opening/closing the 3D map, Spanish display with canonical choices preserved, and a 390px layout without horizontal overflow. Both disposable investigations used during verification were deleted. The canonical Investigation Mermaid diagram was rendered and inspected. Cross-project linking/spawning remains future work; live deployment has not been verified for this release.

## Specialized business project types — 2026-10-22

Added five selectable templates: E-shop (generic), Shirt E-shop, SaaS, Importation, and Consultancy. Each has five stages with purpose-specific questions, examples, final outcome/follow-up prompts, and Spanish copy. Existing answers, comments, reviews, revisions, progress, and membership checks are reused. Metadata synchronization now identifies each template's capture nodes rather than hard-coding supported type names; flow selection validates against the template registry. No external shop, payment, logistics, or consultancy integrations are created.

All 31 local tests and the production build passed. Tests apply migration 005 in isolated PGlite, select every new type, synchronize name/description, persist and retrieve answers/history, reject cross-flow questions and outsider access, and prevent changing an existing flow. Before applying the additive flow-ID constraint migration to the configured development database, prior migration checksums were verified and affected records/constraint/ledger were privately backed up outside the repository. Migration 005 applied; all 16 pre-existing flow records remained unchanged. No service was provisioned.

Authenticated Chrome checks passed for all five new types: eight total chooser options, correct five-stage selection, answer saving and return to the stage list, persisted answer on reopening, Spanish display preserving user content, and no horizontal overflow at 390px. Each disposable test project was deleted. These are local checks against development services; the changes have not been pushed or verified live.

## Project To-do and Lock-In file compatibility — 2026-10-22

Migration 006 adds project task trees, task-list revisions, duplicate-import receipts, and task activity kinds. Task lists are independent of guided flows and available before selecting one. The browser offers creation/editing, nested subtasks and computed numbers, statuses, filters, expansion, explicit subtree confirmation, and file preview/download controls. All current project members can perform task operations; existing app admission and membership policy apply to reads, mutations, and exports. Limits are 512 KB per source file, 2,000 tasks per project, and 32 nesting levels.

All 35 local tests and the production build passed. New SQL tests cover task trees/status semantics, metadata edits, scoping and removed-member denial, stale subtree operations, subtree deletion/renumbering, import/export round trips, duplicate/invalid imports, rollback, and whole-project cleanup. Existing project/collaboration/flow tests apply the new migration too. Prior migration checksums and activity constraints were verified, affected records were privately backed up outside the repository, and migration 006 was applied to the configured shared development database. Pre-existing activity records were verified unchanged; no service was provisioned.

The authenticated `e2e/tasks.spec.ts` passed against development services: tasks before flow selection; add/edit/nest; canceled and confirmed completion; persisted collapse; filtering; preview cancellation; selected-project import; downloaded export; duplicate rejection; two-tab conflict recovery; confirmed subtree deletion and renumbering; guided-draft preservation while switching tabs; Spanish controls; and phone overflow. Its synthetic project is deleted by test cleanup. A synthetic file produced by Nakama's export converter was also opened in the actual Lock-In Go app using `LOCK_IN_DATA` pointing at a temporary file: it displayed the parent, `1.1` subtask, and correct In Progress/Ready states. The real Lock-In state file was not read or modified, and pre-existing Lock-In source changes were preserved.

Import is an append operation, not a merge or live sync. It preserves task hierarchy, titles, statuses, collapsed flags, and timestamps while remapping IDs. An exact same normalized source project is blocked on repeat import. Export contains only the current project's tasks and name in a Lock-In version 1 state, excluding guided answers, comments, application memberships, and other projects. Guided-context export remains unimplemented. No push or deployment has been performed for this slice.

The final styled browser run passed after refining controls and Spanish status labels; desktop, phone, and import-preview screenshots were inspected. Import inserts the validated ordered tree in one database statement, keeping its transaction independent of per-task network latency.

## Unread comment notifications — 2026-10-23

Migration 007 adds per-user comment read receipts with comment-deletion cascades. The header bell lists/counts only undeleted comments by other people on current memberships, with 25-item keyset pages, English/Spanish states, explicit read controls, and exact project/stage/node/comment links. Visible discussion comments mark read after one foreground second. Bell refreshes do not refresh discussion forms or clear drafts.

All 36 local tests and the production build passed. New SQL coverage checks per-person persistence and idempotence, own/deleted exclusions, removed-member access, unauthorized receipt attempts, pagination, old-comment targeting, cross-project targeting denial, edit semantics, invalid inputs, and project-deletion cleanup. The configured development database's six existing migration checksums and matching pooled/direct targets were checked, and a private pre-migration ledger/count snapshot was saved outside the repository before applying migration 007. Earlier migration checksums were verified unchanged afterward. No service was provisioned. Application push/deployment remains pending.

The authenticated Chrome notification check passed against development services: opening without clearing unread state, explicit marking, paginated older comments, direct links to comments beyond the first discussion page, visible-comment receipts, desktop overlay stacking, 1440px chat positioning, phone overflow/panel layout, and Spanish labels. Desktop/phone screenshots were inspected; disposable projects/comments/receipts were removed.

## Footer preferences and smaller bell — 2026-10-23

Language and desktop-density controls now replace the footer description on the right. The header bell uses an 18px icon in a borderless 28px desktop control, retaining a 44px touch target on coarse pointers. Type checking and the production build passed. Authenticated Chrome checks verified footer placement, language/density changes, bell dimensions/border, and no phone overflow; desktop/phone screenshots were inspected. Local implementation only; not pushed or deployed.

## Header project dropdown and centered card circles — 2026-10-23

The separate Your projects chevron fetches membership-scoped IDs/names on opening and displays ordinary navigation links in a fixed 320px scroll region bounded by viewport height. Authenticated Chrome verified navigation, current-project indication, Escape/focus restoration, outside dismissal, phone bounds and inner scrolling using temporary DOM-only entries. Desktop/phone screenshots were inspected. All 36 tests, type checking and the production build passed.

Project-card markers now contain only concentric discs; tooltips/accessibility retain review/revisit details. Explicit midpoint positioning fixes disc alignment. Chrome confirmed all live local project-card markers have no glyphs and their fill centers align within 0.05px; the screenshot was inspected and the build passed. Both changes remain local and unpushed.

## Project artifact library — 2026-10-23

Migration 008 adds project artifacts, bounded private image/Markdown files, per-artifact revisioned to-dos, and body-free artifact activity. The global library, per-project Artifacts tab, optional phase links, private detail/file routes, image lightbox, safe Markdown reader/download, GitHub link validation, explicit Ready to use state, conflict recovery and exact-name deletion are implemented locally. Files use the existing database; no service was provisioned. Image sets allow six files of 2 MiB each; Markdown is one replaceable UTF-8 document up to 512,000 bytes. Large files and artifact version history are not implemented.

All 43 local tests and the production build passed. New coverage includes membership-scoped lists/bytes, removed members and forged nested IDs, actual image-format validation, bounded files and safe filename extensions, required outputs, flow-stage validation, GitHub URL rejection, per-artifact tasks, stale edits/uploads, atomic Markdown replacement rollback, artifact/project deletion with stage-linked artifacts, and safe Markdown HTML/URL/image handling. Older SQL fixtures now apply the current artifact schema too. Project deletion removes artifacts before their referenced flow records.

Before applying migration 008 to the configured development database, pooled/direct target pairing and all seven prior migration checksums were verified; a private ledger/constraint/activity backup was saved outside the repository. The migration applied, and all earlier migration checksums and pre-existing activity records were verified unchanged.

The authenticated artifact Chrome journey passed against development services: project-tab/global creation, optional phase, required-output errors, rejected fake images, sequential multi-image upload, expanded viewer arrows/Escape/focus, private image bytes/no-store and forged-project denial, saved to-dos, rendered Markdown tables/code, disabled unsafe links/HTML, downloaded original filename, readiness, two-tab conflict recovery with drafts, software GitHub links, filtering, phone overflow and Spanish controls. The existing project-task/Lock-In browser journey also passed, including guided-draft preservation. Desktop/lightbox/Markdown screenshots were inspected. Disposable test projects and their files/to-dos are deleted by cleanup. These changes have not been pushed or verified live.

Footer preferences now share a measured 30px height. Administration moved from header navigation into the footer, retaining verified-administrator and signed-in visibility. The production build passed; authenticated Chrome verified the footer link, absence from the header, navigation to Administration, signed-out absence, and phone overflow. The desktop footer screenshot was inspected. These footer refinements remain local and unpushed.

## Single-button project setup and compact flow choices — 2026-10-23

The Projects sidebar now exposes a New project button opening a two-step native dialog: compact type selection, then name/description. Back/Close retain the page-local draft, and final creation atomically saves the project, owner membership, selected flow and its captured answers through the existing services in one transaction. Choose later preserves flow-free projects. Existing project type selection reuses the same compact responsive tile grid, including two columns on phones and complete accessible descriptions.

All 45 local tests and the production build passed. New SQL tests start all eight flow types with correct capture answers and access, preserve deferred type selection, and prove invalid/failed initialization leaves no partial project. Authenticated Chrome verified the single-button entry, type grid/dimensions, Back/Close focus and drafts, selected-flow initialization, deferred-flow chooser, phone bounds and Spanish setup labels. Desktop and phone grid screenshots were inspected. The artifact and project-task/Lock-In browser journeys passed through the new entry point as regressions. Earlier creation browser fixtures now open setup explicitly; density/language tests close/reopen the dialog around footer preference changes. No database migration or service provisioning was needed for this setup change. Changes remain local and unpushed.

## Many-to-many project lineage — 2026-10-23

Migration 009 and the lineage service support multiple sources and multiple spawned projects, source selection during atomic setup, bidirectional navigation, and linking/unlinking existing projects. Each endpoint keeps independent members and content. Both-endpoint membership is required for writes; lists omit inaccessible endpoints entirely. Self-links and recursive cycles are rejected, with graph writes serialized across transactions. Deleting a project removes its incident links while preserving other projects.

All 46 unit/SQL tests, type checking, and the production build passed. New coverage exercises multi-source/multi-child graphs, duplicate links, direct/transitive cycles, member/non-member and removed-member access, hidden destinations, rollback after a valid first source and an inaccessible later source, malformed IDs, and independent project deletion. Authenticated Chrome verified preselected source setup, additional sources, both navigation directions, existing-project link/unlink, phone bounds, and Spanish controls. A real concurrent pair of opposite link writes against the development database admitted exactly one edge and rejected the other. The existing guided setup browser journey also passed; its closed dialog now unmounts its controls while keeping page-local draft state. The phone relationship panel screenshot was inspected, and canonical document links resolve.

Before applying migration 009 to the configured development database, pooled/direct target pairing, all eight earlier migration checksums, and the absent new table were verified. A private migration-ledger/activity snapshot was saved outside the repository. After application, the ninth checksum, previous ledger, and pre-existing activity were verified. Disposable browser projects were removed. No service was provisioned. Changes remain local on `codex/project-lineage`; they have not been pushed or verified in the live deployment.

## Database normalization and strict TypeScript — 2026-10-23

The schema/type contract is described in [architecture](architecture.md#schema-and-typescript-contracts--2026-10-23). For a schema change, add a migration without modifying applied files, run `npm run db:types`, and commit the migration and generated types together. `npm run typecheck` first runs `db:check`; the unit suite independently checks generated output too. Keep query projections explicit and decoded, and use generated enums in validators instead of repeating string unions.

A disposable real Postgres database is available for browser and concurrency checks:

```sh
npm run db:local
```

This starts a fresh local cluster at `127.0.0.1:54331`, applies all migrations transactionally, reads no hosted database credentials, and removes its temporary data on shutdown. It uses the development-only embedded-postgres binaries; it does not create system users. The displayed local password is a synthetic fixture credential. In separate terminals, explicitly override the database for both application and tests:

```sh
DATABASE_URL='postgresql://postgres:nakama-local@127.0.0.1:54331/postgres' npm run dev -- --port 3011
DATABASE_URL='postgresql://postgres:nakama-local@127.0.0.1:54331/postgres' npm run test:e2e -- e2e/artifacts.spec.ts e2e/tasks.spec.ts e2e/project-links.spec.ts e2e/project-setup.spec.ts
npm run db:verify-local
```

Clerk development authentication/admission still uses the existing local test configuration. `db:verify-local` is deliberately restricted to this fixed local database and uses disposable synthetic projects. It checks real concurrent opposite project links, task-parent cycles, and uploads past the six-file limit; each rejected write must return the database constraint SQLSTATE. It also reads scoped comments/derived activity through node-postgres decoders and verifies a failing migration rolls back, emits no premature Applied message, and omits its synthetic private row from logs. PGlite remains the fast isolated SQL/migration test engine; production-style contention is checked separately with real Postgres. See the [embedded-postgres project](https://github.com/leinelissen/embedded-postgres) for local binary support.

During initial local verification, migrations 010–012 were left unapplied to the configured shared development/public-release database. They remove the old artifact JSON task column and make file size generated; old application queries are incompatible. Back up and coordinate these migrations with the matching application release, with writes paused during the cutover. Build/test success is not a deployed schema or live verification.

The migration runner now rejects a pooled endpoint, non-prefix migration history, and altered applied checksums. Applied messages are emitted only after commit; database failures report the migration name/SQLSTATE without row-bearing Postgres DETAIL. A failed legacy-data conversion preserves the old JSON column and rows transactionally. No automatic production migration step has been added.

Verification completed locally: all 53 tests, schema-generation drift check, strict type checking, and the production build passed. The populated migration fixture preserves task IDs/order, file bytes, revisions and unrelated project data; malformed legacy data rolls back without dropping the original JSON. A 100-task save stays within 20 database queries, and library results contain counts without task titles/IDs. Authenticated Chrome passed the artifact, project-task/Lock-In, project-lineage and guided-setup journeys against the disposable real Postgres database, including conflicts, draft retention, private files, phone layouts and Spanish. Artifact/setup checks were repeated after the final projection changes. Native concurrent writes and safe migration failure/rollback checks passed. Canonical file links and heading anchors resolve. The local app/database processes were stopped after verification. The shared database's nine original migration checksums were verified unchanged. That initial verification preceded the authorized release recorded below.


## Schema refinement released to main — 2026-10-23

The user authorized applying the changes to main and running the required migrations. Implementation commit `fae304f5b42c87b99ee54a26920e94fc9ab31c54` was fast-forwarded to main and pushed. The matching Vercel production deployment was built and ready before database changes. An authenticated disposable-project probe established that the live app and configured direct connection use the same database; the probe was removed.

A consistent private public-schema archive and row snapshot were saved outside the repository and restored into a private local Postgres instance. All three migrations passed against that copy, preserving every existing record, file payload, revision, and artifact-task ID/order. Vercel's project-pause command required a human terminal confirmation and was not automated. The cutover instead held database table locks: a final consistent backup was taken while writes were blocked, migrations 010–012 were staged in one transaction, all preservation checks and twelve checksums passed inside that transaction, the prepared deployment was promoted, and the transaction committed. Original migration files and their nine checksums were unchanged. Private backups were retained; the rehearsal database was stopped and removed.

The production alias [Nakama](https://nakama-brown-eight.vercel.app) was confirmed on a READY deployment from main with the exact implementation SHA. All twelve applied migration checksums were rechecked against the repository. Authenticated Chrome passed the full artifact, project-lineage, guided-setup and project-task/Lock-In journeys against this live alias. This includes typed image/Markdown/software outputs, private file responses, artifact task saves, two-tab conflicts, multiple project sources, link/unlink/navigation, guided-draft preservation, phone layouts and Spanish controls. Disposable browser projects and their dependent records were removed by fixture cleanup. The 53 local tests, strict type checks, and build had already passed for this implementation.

The normalized schema and matching code are now released. No credentials, backups, private row snapshots, or project contents were added to Git. Future migrations should retain the same preflight, backup/restore rehearsal, and code/schema coordination discipline.

## Complete read validation and duplicate index removal — 2026-10-23

Implemented locally on the read-validation branch. The raw Database/Queryable contract returns unknown rows and has no caller-supplied result generic. Every consumed SELECT/RETURNING projection in application services uses queryRows with explicit validators, including notifications, invitation acceptance, revisions, comment mutation, file bytes, and existence checks. Unused lock/write results remain raw. Notification types are inferred from their decoder, and projection schemas remain checked against generated storage types.

Migration 013 removes project_tasks_order only; task_sibling_order retains uniqueness and its ordered index. Populated migration tests preserve all task fields/order and confirm duplicate positions still fail with SQLSTATE 23505. No generated row types change because no columns or enum values change. The migration was later applied to the shared Nakama database; release verification is recorded below.

Validation: 56 tests passed, including malformed-driver-result rejection with safe errors, invitation/comment rollback, and compile-time rejection of undeclared raw fields and query result generics. Schema generation check, TypeScript, and production build passed. Disposable native PostgreSQL checks passed for concurrent integrity, migration rollback, notification dates/cursors, invitation acceptance, and Markdown/file bytes. No deployment or hosted-data changes were performed.

## Backend logging — 2026-10-23

Local operational logs default to `.nakama/logs/backend.jsonl` and its `.1`–`.3` archives. The folder is Git-ignored and excluded from deployment bundles. Use `NAKAMA_LOG_LEVEL=debug` when reproducing a problem to include every query; normal `info` retains outcomes, slow work, and failures. `NAKAMA_LOG_FILE` can select another trusted local `.jsonl` path; `off` disables the local copy. Vercel always uses stdout/stderr instead of a persistent file. Local production-mode runs are tagged `local`, hosted releases use their Vercel environment and commit SHA.

```sh
npm run logs -- summary
npm run logs -- errors --since 30m
npm run logs -- recent --limit 40
npm run logs -- trace TRACE_UUID --since 1h --json
npm run logs -- query QUERY_FINGERPRINT --json
npm run logs -- summary --file /absolute/path/backend.jsonl --json
npm run logs:pull -- --since 30m --environment production
```

Summaries read both local backend logs and imported `.nakama/logs/vercel.jsonl` archives. They show repeat-error fingerprints, safe source locations, sample trace IDs, operation latency percentiles, and slow/failed query fingerprints. A returned `x-nakama-request-id` header identifies the request trace; `error.id` links repeated reporting of the same failure across layers. Query fingerprints intentionally contain no SQL: inspect the logged code location in the matching commit. `--since` accepts minutes/hours/days; `--limit` bounds displayed entries. Malformed/truncated/unrelated records are counted and skipped, and overlapping pulls are deduplicated when reading. An empty window is not evidence of successful operations; check the log level, environment, release, and whether import/collection covered the relevant time.

Production import uses the existing linked Vercel project and CLI login. Its default window is 30 minutes because Vercel rejects a one-hour runtime-log window; use a shorter interval when needed. It fetches at most 1000 platform entries by default (10000 maximum) with a 45-second process timeout, and retains only validated application records and recognized system-failure evidence; see the diagnostic catalog below. On busy windows narrow `--since` or adjust `--limit`; retained provider history and pagination can limit coverage. It never deploys or changes environment variables. Use `npm run logs:pull` before diagnosing a hosted incident, then inspect the summary, trace, and matching source. Never print raw provider logs or read project contents just to diagnose an error. Retain request/function argument logging as disabled in Next configuration.

Failure investigations should distinguish expected validation/permission/conflict rejections from unexpected backend errors. A successful database statement can still be followed by a decoder rejection and transaction rollback; use the transaction/action outcome, not a single query-success event, to determine whether a write committed. A commit_unknown outcome means the connection failed after the transaction callback completed; rollback_failed means the rollback could not be confirmed. Neither establishes that replay is safe. Do not replay mutations merely because a client lost its response. Sink warnings indicate the local file may be incomplete; use stdout/provider records as the fallback.

Logging validation (local): all 68 tests, generated-schema/type checks, and the production build passed. Tests cover private-data exclusion, hostile error properties, concurrent trace isolation, handled/conflict/navigation classification, production-minified domain errors, sink-failure isolation, rotation/permissions/symlink rejection, bounded imports, CLI summaries, slow-query visibility, write commits, and ambiguous commit outcomes. Four authenticated browser journeys passed during this change (guided setup, unread notifications, complete artifact workflow, and explicit logging verification); the latter verifies replaced caller trace headers, normalized private routes, query totals, and expected private-file 404 rejection. Native PostgreSQL verified row-DETAIL redaction, safe SQLSTATE propagation, correlated errors and actual rollback. The build bundle check inspected 22 deployment traces with populated local logs and found zero operational files. CI now seeds a synthetic ignored log file before building and runs this exclusion guard afterward.

Before the logging implementation was released, the Vercel importer was exercised read-only against the linked production project: unrelated platform records were excluded and zero application events were imported. That pre-release empty result did not establish production logger behavior. Existing development services and authentication were reused for isolated browser tests; synthetic projects were removed and the disposable database was stopped. No new service was provisioned.


## Typed diagnostic catalog — 2026-10-23

Implemented locally on the existing read-validation/logging branch. `diagnostics.ts` owns runtime-validated discriminated unions and inferred TypeScript types. Each diagnostic code has an exhaustive catalog entry with a title, severity, investigation guidance, and retry policy. Expectedness (`unexpected`, `rejected`, `conflict`, `navigation`) stays separate from failure family. No collector automatically retries writes or changes services.

| Family | Evidence |
| --- | --- |
| type | TypeScript diagnostic number, config/compile phase, and safe source position |
| build | Failing Next or generated-schema check; generic build failure does not claim a root cause |
| contract | Invalid database results, consumed Clerk response shapes, or invalid inputs, distinguished by boundary |
| backend | Unexpected application failures, policy rejection, revision conflict, and navigation |
| database | Explicit driver boundary with SQLSTATE, approved transport code, or an unknown driver cause |
| dependency | Clerk operation/status/code/request ID/retry delay, or a safe Vercel collection-failure reason |
| compute | Explicit hosting failure code/system event, V8 fatal heap-exhaustion diagnostic, supervised process exit/signal, or local log-storage failure |

```sh
npm run logs -- doctor
npm run logs -- diagnostics --family dependency --since 1h
npm run logs -- diagnostics --code DB_RESULT_INVALID --json
npm run logs -- show ERROR_OR_TRACE_UUID --since 1d
npm run logs -- diagnostics --maps /absolute/path/to/matching/.next --json
npm run logs -- diagnostics --file /absolute/path/to/downloaded/checks.jsonl --since 7d
```

The reader includes backend, imported Vercel, and `.nakama/logs/checks.jsonl` archives. It deduplicates the same opaque error across layers and adds observed transaction outcomes to the explanation. SQLSTATE-specific checks supplement the catalog. `--json` returns structured evidence and guidance; `--family`/`--code` select displayed entries. Legacy version-1 errors remain readable and are counted separately when they lack the newer diagnostic field. An empty result is never a health assertion.

`npm run typecheck` now supervises the generated-schema check and a TypeScript compiler-API worker. Compiler errors become `TYPESCRIPT_COMPILE_FAILED` records with diagnostic numbers and locations; neither diagnostic messages, source excerpts, literal types nor compiler suggestions are persisted. The process exits nonzero on errors. For the full compiler explanation in a trusted local terminal, use `npm run typecheck:explain`; this intentionally prints ordinary compiler text and must not be redirected into the private diagnostic archive. `npm run build` runs these checks before Next and records Next failure separately. CI always uploads its validated `checks.jsonl` files as a seven-day `backend-diagnostics` artifact, including failed runs; download an artifact through existing GitHub access and inspect it with `--file`. This workflow has been tested locally; remote CI execution remains pending push. Successful CI also retains a private seven-day `backend-source-maps` artifact containing server maps and the matching build identity for offline symbolication.

Build/start/dev commands supervise the child process. They scan a bounded, transient stderr window for the documented V8 fatal heap-exhaustion diagnostic and record only a fixed runtime code, discarding the text from diagnostic storage. Other failures record abnormal exit codes/signals without installing handlers that suppress Node crashes; SIGINT/SIGTERM are operator shutdowns. A killed supervisor or entire machine cannot record its own termination. Typecheck/build stages share a trace across their child processes. Builds carry a unique build ID derived from source/configuration, Git revision, Node version and a random per-compilation nonce. The build metadata records the committed release separately from the uncommitted checkout identity. Production start reads the built identity rather than assigning the current checkout's identity to an older bundle. Development identity describes its startup snapshot; hot edits are not immutable release artifacts.

Server production source maps are enabled; browser source maps remain disabled. The offline `--maps` reader requires a record's build ID to match `.next/BUILD_ID`, reads bounded map files and returns only validated original code positions. It never emits embedded source contents. Mismatched or unavailable maps are explicitly labeled. Preserve the matching build privately when investigating a release; maps are not downloaded or published by the logging tools. Operational files remain excluded from deployment tracing.

Clerk calls, including middleware, identity lookup, allowlist, waitlist and invitation candidate reads, use the provider adapter. Consumed response projections are decoded independently of SDK declarations. Pagination with an incomplete response is a contract failure. Original response/error bodies, messages, unknown provider codes and credential material are discarded. Framework navigation is preserved. Provider request IDs are retained only when they match the narrow approved format, so some provider failures may have no usable request ID. No automatic service retries were added.

The Vercel importer uses the installed CLI's typed runtime-log envelopes. In addition to validated application JSON, it accepts explicit approved compute codes or system-produced error/fatal events. System errors without a specific code become `COMPUTE_FAILURE_UNKNOWN`; `FUNCTION_INVOCATION_FAILED` likewise does not prove memory exhaustion. Ordinary app messages mentioning a timeout cannot assert a compute incident. Raw system messages, request paths/queries, headers and envelopes are never saved; only a normalized route, timestamp, safe request/deployment correlation and catalog evidence survive. Imported platform-only events use `release: unknown` unless matching application evidence provides source identity. Match the deployment ID with application records before diagnosing code. Log access/history, sampling and pagination still bound coverage; missing events are not success evidence. See [Vercel runtime log CLI](https://vercel.com/docs/cli/logs), [timeout semantics](https://vercel.com/docs/errors/function_invocation_timeout) and [generic invocation failure](https://vercel.com/docs/errors/function_invocation_failed).


Collection failures are themselves catalogued as Vercel dependency diagnostics. CLI stdout/stderr is inspected transiently against fixed patterns; only a safe reason such as authentication, project access, unsupported CLI, invalid time window, timeout, or unknown is retained. A failed import does not make an empty incident window healthy.

A memory failure requires Node's explicit fatal heap-exhaustion diagnostic, observed by the supervisor or in a system-produced hosting log. An OS-level memory kill without that evidence stays unclassified; SIGKILL alone is insufficient. The recognizer follows the documented [Node CLI heap-limit diagnostic](https://nodejs.org/api/cli.html#--max-old-space-sizesize-in-mib), not an assumed Vercel memory error code.


Pre-release diagnostic-pass verification: 81 tests passed, including compiler rejection and recovery, typed negative contracts, provider privacy/contract/navigation checks, real process termination, explicit memory evidence, database boundary/transaction certainty, hosting normalization and request/deployment correlation, collector failures, CLI output and source-map mismatch protection. Strict type checks and production build passed. A real compiled server map was resolved back to its original project-service line; the deployment trace guard inspected 22 traces and excluded operational files. Four distinct authenticated browser workflows passed (artifacts, project setup, notifications and logging); logging additionally verifies the typed rejection family and built identity. Real PostgreSQL concurrency, decoded activity and safe migration rollback checks passed. Local app/database processes were stopped and synthetic fixtures removed.

The hosted importer was exercised read-only. Vercel accepted 15-, 30-, 31-, 45-, and 59-minute windows and rejected a one-hour window with a structured `bad_request`; the importer maps this to `DEPENDENCY_REJECTED` with `invalid_time_window`, not an empty successful incident report. `--since`/`--until` accept relative intervals or explicit UTC timestamps. No raw provider output was saved.

### Vercel test readiness — 2026-10-23

Main commit `b1fd062ca30de1f2344568299be22cea3ffff890` was confirmed READY and PROMOTED on the production alias. Migration 013 was applied to the shared `nakama` database after verifying migrations 001–012 and their checksums; afterward all 13 checksums matched, `project_tasks_order` was absent, and `task_sibling_order` still backed the unique position constraint. The migration changes no rows or generated types. A private schema-only preflight record is retained under ignored `.nakama/backups/`.

The local Vercel importer now defaults to the provider's documented 30-minute window. `npm run logs:pull` successfully imported 69 validated events; the subsequent local summary covered 82 events over 69 traces and contained five dependency diagnostics from rejected collection-window probes, zero unexpected application errors, and no sink warnings. This is a bounded log sample, not a production health assertion. A preview build for the importer-default adjustment is still pending its PR.

## Exception and logging hardening — 2026-10-24

Implemented locally, following an audit of the exception and logging path; not released.

- **Logs no longer vanish on a bad field.** Environment-derived identity (`NAKAMA_BUILD_ID`, `VERCEL_DEPLOYMENT_ID`, release) is dropped when malformed instead of discarding every record, and a `CONFIGURATION_INVALID` diagnostic is emitted once. If an event itself fails validation, a `logging.record_invalid` notice lists only the field names (`invalidFields`), at most once a minute; `npm run logs -- summary` reports the count. A missing event is still not evidence of success.
- **Rendering errors are traceable.** Next's opaque `digest` is stored on `error.digest` (only when it matches a strict shape; redirect digests are excluded). `src/app/error.tsx` and the new `src/app/global-error.tsx` show it as a reference and use `retry()` (refetch) instead of `reset()` (re-render only). `npm run logs -- show REFERENCE` accepts a digest.
- **Handled unexpected failures carry a reference.** `ActionState.reference` holds the logged error ID, set centrally by `observeAction` only when the failure was unexpected; the shared `Feedback` component displays it. Rejections and conflicts get none.
- **Wrapped causes.** Classification looks up to three `cause` levels for an _approved_ code (SQLSTATE or transport code) and never reads cause messages or properties.
- **Middleware and request share a trace**; `/wiki` and `/glossary` routes are named.
- **Agent verdict:** `npm run logs -- summary --fail-on unexpected` (also `doctor`, `errors`) exits 2 when the window contains unexpected failures; rejections, conflicts and navigation do not. An empty window exits 0 and proves nothing.

Not changed: domain `catch { throw new ProjectError(...) }` blocks (image decoding, Lock-In import) still report any failure as a user rejection, because their validators throw plain errors that cannot be told apart from bugs without changing those validators. Browser-only failures remain unlogged; a client report endpoint is a proposal pending a privacy decision.

## Feature architecture and component-library verification — 2026-10-23

Implemented locally on `codex/feature-architecture`; no hosted migration, push or frontend deployment was performed for this pass. [Architecture](architecture.md#feature-ownership-and-frontend-composition--2026-10-23), [engineering preferences](engineering-preferences.md), [the component library](component-library.md), and [frontend measurement](frontend-performance.md) define the ownership and contribution pattern. The separate agent-harness work remains independently owned; do not accidentally include its working copies in this refactor's commit.

The flat `src/components` / `src/lib` trees and route-owned action files have been replaced by feature ownership, shared contracts/UI and server infrastructure. The component library is consumed by the application and Storybook. Storybook 10.6.3 builds successfully with 23 synthetic stories and nine documentation entries; its locale/density toolbar shares the application translator and styles. No component hosting service or package publication is configured.

Local verification on the final application source:

| Check | Result |
| --- | --- |
| Strict type/schema checks, architecture checks, catalog drift, zero-warning ESLint and Prettier | Passed |
| Service/SQL/diagnostic/type/architecture/SSR-control tests | 85 passed |
| Production build | Passed |
| Operational-file deployment exclusion | 22 traces passed |
| Storybook/story/test-tooling deployment exclusion | 20 server traces passed |
| Static Storybook build | Passed |
| Component browser checks | 14 passed: keyboard/focus, retained panels, serious/critical Axe checks on selected examples, Spanish phone picker, centered progress |
| Production-preview browser checks | 2 passed at 1440px / 390px, including JS budget, overflow, and map dismissal/focus |
| Authenticated integrated workflows | 11 distinct checks passed across artifact output/files/Markdown/conflicts, collaboration, density, language, logging, notifications, project lineage/setup and hierarchical task/Lock-In behavior |

The authenticated checks used an explicitly overridden disposable PostgreSQL database and existing Clerk development test setup. The older density/language tests need `E2E_OWNER_EMAIL` set to the existing admitted administrator identity; their old default owner is not currently admitted. No admission bypass was added. The old standalone three-identity invitation journey was not included in this final set; service authorization tests and the scoped collaboration workflow cover access behavior, but that is not a substitute for an independently prepared three-person live journey.

The artifact regression run exposed input accepted before hydration. Shared controlled fields now wait until handlers are attached, while uncontrolled/hidden server-form fields remain usable. The artifact journey then passed, including two-tab draft retention. A stale density test's transient success-message assertion was replaced with the existing stage-return navigation plus reopening the answer and verifying persisted content. Column ordering/shared top edges passed at 1280/1440/1900px in both densities. The desktop answer screenshot was inspected.

The final local public `/preview` sample loaded 673,284 raw / 199,255 gzip JavaScript bytes across 12 same-origin scripts at desktop and phone widths, compared with 786,317 raw / 236,662 gzip bytes across 14 scripts before the refactor: 37,407 fewer gzip bytes (15.8%). Neither sample overflowed horizontally. The 220,000-byte gzip budget allows approximately 10% headroom above the new sample. External provider resources are excluded; this does not establish field Web Vitals or authenticated-route payload performance.

Canonical links were checked. Browser error context/screenshots and local measurements remain ignored; temporary test runner output is removed after review. The disposable database and test app servers are stopped after verification. Storybook can remain running locally for component review. Remote CI and a deployed user journey for this refactor remain unverified until release.

## Shared interface icons — 2026-10-23

Implemented locally on `codex/icon-library`: a pinned Lucide React dependency, a typed 31-icon shared catalog, and a Storybook catalog. Common control, navigation, workflow, artifact and saved-state symbols use the library. The custom Nakama wave and concentric progress geometry remain unchanged. Architecture checks reject direct Lucide imports outside the catalog and custom inline SVGs outside the wave.

Verification: 86 tests, strict type checking, lint, formatting, production build and static Storybook build passed. All 14 component browser checks passed on rerun after a development-server reload interrupted two initial accessibility checks. The Storybook catalog was visually inspected. No database migrations, push, or deployment was performed.

## Compact discussion conversation — 2026-10-23

Local implementation: compact incoming/outgoing message bubbles, author labels, short UTC timestamps with complete dates available to assistive technology and on hover, and a small composer. A shared native chevron disclosure holds permitted edit/remove actions, with keyboard activation, Escape/focus restoration, outside dismissal and automatic closure after action selection. Existing author/owner permission conditions, delete confirmation, revision conflicts, link parsing and read tracking remain in Discussion. Added a synthetic conversation story and browser checks; updated the authenticated collaboration scenario for the new disclosure, but did not rerun that service-backed scenario for this visual change.

Verification: 86 tests, strict types, lint, formatting, production build and static Storybook build passed. All 15 component browser checks passed, including compact phone layout, action selection, keyboard and dismissal behavior, and serious/critical accessibility checks on the conversation. Visual inspection caught the initial small-text contrast issue, confirmed by Axe and corrected. Changes remain local; no push or deployment.

## Answer field sizing — 2026-10-23

Fixed the compact answer form's grid placement: a narrow-layout override removed its second explicit column while status/choice fields still occupied column two, causing an implicit column to squeeze the answer. Forms now use the normal vertical stack in both densities; answer, direction and status controls are bounded to the full available form width. Extracted the actual fields into a presentation component for reuse in responsive stories; editor draft, conflict and save behavior stays in AnswerEditor.

Type checking, lint, production and static Storybook builds passed. All 17 component browser checks passed. The two answer-layout cases cover widths 390/1024/1280/1440/1900, both densities and narrow/wide panels, with and without direction choices; they verify full-width answers, status underneath, no page overflow and draft retention across resizing. Visually inspected the narrow desktop story. Service-backed save/conflict workflows were not rerun for this presentation change. Local only, not pushed.

## Project/artifact picker in chat — 2026-10-23

Local implementation: the composer opens a searchable, fixed-height dialog and inserts a named project/artifact reference at the selection. Queries verify source membership and filter destination membership, decode bounded metadata and return at most 40 matches plus a continuation hint. No file data or descriptions are loaded, no link grants access, and reference navigation does not prefetch private destination pages. Link labels are explicitly shared text. Existing HTTP(S) links remain supported without enabling arbitrary Markdown or HTML. No database migration or hosted service is required.

Verification: 89 unit/service/contract tests passed, including isolated SQL authorization, removed memberships, literal search, bounded results, safe parsing and insertion limits. All 19 component browser checks passed, including search errors/retry, no matches, keyboard/focus, phone sizing, contrast, actual composer selection replacement, preventing Enter in search from posting, synthetic submission/rendering and retained over-limit drafts. Type checking, lint, formatting, production and static Storybook builds passed; the phone picker was visually inspected. The full Clerk-backed multi-user journey and live deployment were not rerun. Changes remain local and unpushed.

## Frontend performance tracking and bundle diagnostics — 2026-10-23

Local implementation: upgraded [frontend measurement](frontend-performance.md) (`scripts/frontend-metrics.ts`, `scripts/check-frontend-bundle.ts`, `tests/browser/frontend.spec.ts`, and `tests/frontend-performance.test.ts`). `npm run frontend:report` provides instant static `.next` per-route First-Load JS decomposition (framework runtime, root layout shell, route-only client JS, and on-demand lazy chunks) alongside TypeScript AST client-import hotspot detection across all 37 `"use client"` components. `npm run frontend:measure` adds accurate headless browser timings (removing the earlier 1,500ms sleep inside `navigationMs`), Web Vitals (`FCP`, `LCP`, `CLS`, `longtask`), Chromium CDP layout/script durations and JS heap usage, and interactive `/preview` stage/node transitions plus lazy 3D map chunk transfer (`135,751` B gzip), persisting Zod-validated snapshots to `.nakama/performance/{latest.json,report.json,history.jsonl}`. `postbuild` (`frontend:check-bundle`) now enforces static route/chunk budgets alongside deployment-trace exclusions.

The static route and AST analyzers surfaced two concrete optimization targets on `/projects/[projectId]` (`274,309` B total gzip, `+77,557` B route-only gzip): `src/shared/i18n/es.json` (`26,278` B gzip) pulled in via `formatDate` imports in client collaboration/guidance components, and `zod` (`40,035` B gzip) pulled in via `src/features/tasks/lockin-format.ts` in `task-list.tsx`. Changes remain local and unpushed.

## Table-shaped loading states — 2026-12-01

Explorations, Consultancy, and Job Search use the same table frame and column definitions in their loaded views and Ant Design skeletons. The placeholders share each register's responsive columns, including the Job Search mobile list. Route and keyed data-loading boundaries keep page titles and loading labels off the visual layout; screen readers still receive a loading status.

## Animated loading skeletons and compact project timelines — 2026-10-23

Local implementation on `codex/skeletons-and-compact-timeline`:
- `LoadingState` (`src/shared/ui/loading-state.tsx`) now supports structured skeleton variants (`stack`, `cards`, `workspace`, `compact`, `map`) with inner `.loading-bone` elements (`loading-bone-title`, `loading-bone-line`, `loading-bone-short`, `loading-bone-dot`, `loading-bone-tiny`, `loading-bone-timeline`, `loading-bone-row`) and a subtle shimmer + pulse animation (`loading-shimmer`, `loading-pulse`) disabled under `prefers-reduced-motion: reduce`.
- Route-level `loading.tsx` skeletons now cover `/projects` (now a register skeleton above), `/artifacts` (`cards`), `/projects/[projectId]` (`workspace`), `/projects/[projectId]/artifacts/[artifactId]` (`stack`), `/preview` (`workspace`), `/admin` (`stack`), `/invitations/accept` (`stack`), and `/access-required` (`stack`).
- Client-side dynamic imports (`JourneyMiniview`, `AnswerEditor`, `StageReviewForm`, `MarkdownReader`) and async-fetching popovers/dialogs (`NotificationBell`, `ProjectNavigation`, `ReferencePicker`) render `<LoadingState>` skeletons instead of bare text or unstyled gaps.
- `.project-card` and `.project-timeline` (`src/features/projects/styles.css`) now use tighter vertical padding (`10px 14px` comfortable, `8px 12px` compact desktop), smaller card titles (`15px` comfortable, `13.5px` compact desktop), `26px × 26px` desktop management icon buttons (`44px × 44px` preserved on coarse pointers), `11px × 11px` `.timeline-marker` dots (down from `24px × 24px`) with vertically centered `top: 5px` connectors, `4px` placeholder bars, and compact stage labels (`9px`) and counts (`8px`).
- `.stage-card`, `.stage-list`, and `.journey-hint` (`src/shared/ui/styles.css` and `src/features/guidance/styles.css`) now use smaller typography and spacing: `.stage-card h2` reduced to `15px` comfortable / `14px` mobile / `12.5px` compact desktop, `.stage-label` reduced to `10px` / `9px` compact, `.stage-card small` reduced to `9.5px`, `.stage-number` reduced to `10px`, `.journey-hint` reduced to `11px` / `10.5px` compact, `.journey-stage-heading h2` reduced to `14px` / `13px` compact, and `.answer-panel h2` reduced to `16px` / `14px` compact.
- `.project-working-column` (`src/features/projects/styles.css`) is now framed as an enclosed window surface (`background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px` compact / `16px` comfortable) with `.project-work-tabs` styled as its integrated top header bar (`background: #13211e`), visually matching the left Discussion window and right sidebar panels.

Verification: 93 unit/SQL/contract/architecture tests, strict TypeScript, zero-warning ESLint, Prettier, production build, deployment trace/bundle checks, static Storybook build, 26 component browser checks (`tests/browser/components.spec.ts`, including Axe checks across all five skeleton variants and the compact project timeline story, reduced-motion bone animation check, and `11px` marker / centered connector / card height measurements), and 6 frontend performance browser checks (`tests/browser/frontend.spec.ts`) passed. Pushed to the review branch for Vercel preview testing under user direction; production release remains separate.

## Experiment lab verification and release — 2026-10-26

The lab is local/PR implementation, not a deployed capability. Migration `016_experiment_lab.sql` is additive and creates no example projects or experiment records. Its SQL is exercised against a fresh in-memory PGlite database by the service/access/history suite. No shared hosted database was migrated for this work.

Verification entry points: `make doctor`, `make check`, `make verify`, `make frontend`, and `STORYBOOK_PORT=6017 npm run test:components -- --grep 'experiment lab'`. Component stories use synthetic data and injected actions; they establish rendering, required capture fields, failed-save draft retention, stale-context visibility, brief preview, accessibility and phone overflow behavior. They do not establish a Clerk-authenticated deployed journey. The service suite exercises real migrated SQL for repeated runs, immutable plan/review snapshots, unknown versus zero, separate assessment/action, AI contribution review, stale input reconciliation, project isolation, nested foreign-key enforcement and revoked membership.

Before release, review the migration and back up the intended database through the established migration workflow; apply first to isolated staging, run an authenticated member/non-member/revocation journey, then explicitly authorize hosted migration and deployment. Verify the deployed commit and repeat the real journey. Do not run the normal hosted migration command merely to preview this PR. Full project export, native agent dispatch, authenticated result ingestion and generic evidence-file uploads remain out of scope.

### Safe code-first rollout

The lab now checks schema readiness after project authorization. Before migration 016 is available, its route explains that the lab is being prepared and keeps the existing project tools reachable. Lab operations reject cleanly rather than querying missing tables. The check does not provision or migrate anything. A local test starts from migrations 001–015, verifies outsider denial and the safe pending state, applies 016 to that isolated database, and confirms the existing project survives and the lab becomes available. Merging the PRs permits code deployment; it does not establish that the hosted database has been migrated or the authenticated lab journey has been verified.

## Experiment lab database recovery — 2026-10-26

The production UI's “being prepared” message was caused by unapplied migration 016, not an unfinished lab screen. An authenticated disposable project created through the production alias was found by exact ID/name through the configured database connection, establishing the target. All fifteen existing migration checksums matched. A private public-schema archive was restored to a disposable local PostgreSQL 18 instance; migration 016 applied there with every pre-existing table's row count and content digest unchanged. The repository migration runner then applied only 016 to the confirmed shared database, and all sixteen applied checksums were verified.

Authenticated Chrome exercised the existing live release: frame a claim/method/criterion, start a run, retain attributed observation evidence, complete execution, record an assessment and independent next action, then reload and verify saved evidence/review. The synthetic project and dependent records were removed through the project service. This is live lab verification, not automatic execution of experiments. The regression journey is `e2e/experiment-lab.spec.ts`; its optional `LAB_PREFLIGHT` mode checks the pre-migration message only. Private backups and browser output remain ignored and outside deployment traces.

The accompanying dense-register/Kanban UI passed `make verify` (112 tests, type/schema checks, production build and deployment-bundle exclusions), lint/format checks, Storybook build and ten public-browser checks. All 39 component checks passed, with one accessibility check rerun after Storybook's automatic Axe scan collided with the explicit scan. Authenticated Chrome against the local production build verified at least five dashboard columns at 1800px, full-width board layout, drag-and-drop persistence, status menus, parent/subtask confirmation, nested collapse, Lock-In round trip, stale-edit recovery, guided draft preservation, Spanish and phone overflow. Screenshots were inspected. Hosted UI release verification is separate from these local results.

## Compact project workspace — 2026-10-26

The project heading, experiment cycle and surrounding panels now use tighter spacing. The desktop guided grid gives eight of twelve columns to the main work, with two each for discussion and context. Local verification passed 112 tests, type/schema checks, the production build/bundle exclusions, lint/format and Storybook build, all 39 component checks and ten public-browser checks. An authenticated read-only browser check inspected the real project overview and expanded stage, verified the main/sidebar boundary did not overlap, and checked phone overflow. No project contents were modified by that check. Hosted release status is separate from these local results.

## Project deletion migration — 2026-11-18

Apply migration 023 before releasing the single-statement project deletion. It replaces seven foreign keys from migrations 001 and 002. Existing rows keep their identifiers and content. The previous application code can still delete projects after this migration. The schema suite exercises the upgrade on populated disposable data.

Apply migration 024 before releasing project archiving. Existing projects start in the active list. The authenticated browser check in `e2e/project-archive.spec.ts` exercises both project menus and removes its own disposable project afterward.

## Prospect workflow verification — 2026-11-21

The catalogue uses independent tables, memberships and invitations. Its local tests cover single assignment, handoffs, access grants and revocation. An isolated PostgreSQL rehearsal checked imported dossiers and images against the published source. Project deletion and ownership are tested independently of catalogue access.

## Prospect import and cutover

Apply migrations 025 and 026 to the Nakama database before the first operational import. Before the schema is ready, the catalogue screen displays its migration status. No third-party prospect store is required.

1. Open **Business catalogue → Import catalogue** as the catalogue owner. Use a ZIP of the selected published catalogue release with its index, individual dossiers and assets, or a complete native database package. A standalone browsing index cannot initialize the catalogue. A SQLite database can be imported directly when all its referenced files are already available.
2. Compare the receipt with the source counts. Nakama verifies the original bytes and publishes each complete import transactionally. Failed or interrupted transfers publish no businesses and can be retried. The owner can download the original package. A native import retains all source table rows, rich per-business evidence, legacy pipeline notes, stage history, follow-ups and available image bytes. Publication requires every referenced attachment. A missing dossier, missing image, unreadable image header or mismatched source count aborts the transaction.
3. Open a business and review **Imported records** alongside its current profile and timeline. Each business has one active assignee. Notes, calls, replies, profile edits and sales outcomes save directly to PostgreSQL. Reloads preserve the history. Fresh imports refresh source fields. Corrections made in Nakama, research updates, assignments and native outreach outcomes take precedence. Imported source versions remain separate. The most recent dated full source supplies the current directory fields. A native database wins a tie with a presentation export. A repeated identical package returns its original receipt. Undated or equally dated versions of the same source tier use upload registration order.
4. Point authorized producers at the catalogue before retiring previous writers. For an authenticated and admitted owner, `PUT /prospects/{prospectId}` takes a stable UUID in the path and a JSON body with `name` and `details`. Repeating the same creation is safe. `GET` returns the current profile, revision, research, sources, image references and timeline, subject to prospect visibility. `PATCH` accepts the last read `revision` and any of `name`, `details` or a `research` object. Supplied research fields replace their previous values. A conflicting revision returns HTTP 409. Refresh the record and reconcile before retrying. Use the Prospects screen to log sales activity or hand off responsibility.
5. Verify a native edit and outreach event after reload in Business catalogue. Compare the stored image bytes with the pinned source and have external writers stop using the old store. Code publication alone does not switch a writer, apply a migration or establish that an old export is current.

An isolated rehearsal of the published catalogue compared every stored index row and dossier with its source, verified every image association and content hash, and restored the exact uploaded package. This release contains the data distributed by the catalogue. Historical data exclusive to a separate research database requires its own current export.

Tests exercise interrupted uploads, checksum mismatch, owner-only recovery, actual byte recovery, stable identity, source freshness, field conflicts, preserved outreach and private evidence access. Production migration and import of private data use the configured Nakama database and the selected complete source release.

## Task-board interruption verification — 2026-11-09

Local work on `codex/linear-overnight-qa`, based on `5e31cd1`, addresses the current task-board portions of AHA-59 and AHA-62. Milestone forms and card moves now retain their context while saves are pending; failed Complete/Archive/Delete operations keep the management dialog and error visible. Card-menu Enter activation cannot accidentally submit the dialog it opens. Successful saves and cancellation restore keyboard focus after controls are re-enabled.

Verification used synthetic Storybook fixtures, with no hosted account or database access. Four initial milestone-save regressions failed on the baseline and passed after the patch. The expanded checks also reproduced and fixed accidental keyboard submission and successful-save focus loss.

- `make verify`: passed, including schema/TypeScript, all 116 unit/integration tests, production build, and operational/frontend bundle exclusions.
- `make frontend`: passed, including repository-wide lint and formatting, architecture/generated-flow checks, and Storybook build.
- `STORYBOOK_PORT=6028 npm run test:components`: all 48 passed, including nine new task-board checks for pending, failed and successful saves, keyboard moves, focus restoration, and 320px day/night layouts with no serious/critical dialog accessibility violations. Both narrow-layout screenshots were inspected.
- `git diff --check`: passed.

These results verify the current baseline and this bounded patch, not the separate November 6 iteration/catalogue work referenced in Linear. Those changes were not present in the available Mac checkouts. Authenticated end-to-end journeys, hosted migrations, production behavior, and full iteration/catalogue acceptance were not run. Nothing was pushed, published, deployed or marked Done in Linear.

## Touch and narrow-layout verification — 2026-11-09

The AHA-61 pass on `codex/linear-overnight-qa` reproduced 32px coarse-pointer controls, clipping in the Spanish task-card move dialog, Experiment Lab header overflow, and milestone labels overlapping counts at 320px and 640px. Shared buttons now provide at least 44×44px targets on coarse-pointer devices; text inputs and selects have at least 44px height. Fine-pointer controls retain their compact sizes. Translated action groups wrap, and lab milestone tiles adapt to their available width.

- `make verify`: passed, including all 116 unit/integration tests, schema/TypeScript checks, production build and bundle exclusions.
- `make frontend`: passed, including lint/formatting, architecture/generated-flow checks and Storybook build.
- `STORYBOOK_PORT=6028 npm run test:components`: all 60 passed, including 12 additional checks for coarse/fine-pointer sizes, English/Spanish Daylight/Evening layouts at 320px, milestone label/count separation at 320px/640px/1024px, short-landscape scrolling, cancellation without mutation, and serious/critical accessibility violations in the affected fixtures. Representative screenshots were inspected.
- `git diff --check`: passed.

These are local synthetic-fixture results on the available current baseline, not authenticated end-to-end or hosted-release verification. The separate November 6 iteration/catalogue changes remain unavailable in the inspected checkouts. No production data, schema, deployment or existing checkout was changed; AHA-61 remains open.

### Catalogue and iteration release checks — 2026-11-21

The production catalogue import reconciled 2,483 published dossiers and 2,732 screenshot entries to 2,709 distinct files. The post-import database check found zero missing references or corrupt image files. The owner opened the populated catalogue in Chrome and decoded an original image from a business detail screen. A signed-in isolated browser check exercised sales board movement, search, fullscreen, checklists and Linear links. The published archive is the import baseline. The external research collector writes independently.

The iteration migration introduces a stage on existing experiment rows and a separate append-only reflection history. The project task service does not load reflections. The lab reads the latest revision for each of four questions through bounded key lookups. History pages read 25 revisions and one continuation row in descending revision order.

The backlog shows all accessible businesses in a table. My board queries only the current person’s actively selected cards, and its counts and pagination follow the same rule. Release v450 supplies images for 2,465 of its 2,483 businesses. A detail page displays the source thumbnail first when available and links to the original private file.

## Jobs and interviews

The existing software job manager database owns the ingestion schema `job_manager`. In that database apply [the workspace migration](../integrations/jobs/001_workspace.sql), [the discovery-date view](../integrations/jobs/002_found_dates.sql), [the résumé match migration](../integrations/jobs/003_resume_match.sql), [the interview workflow migration](../integrations/jobs/004_interview_workflow.sql), [the weekly coverage view](../integrations/jobs/005_job_heuristics_coverage.sql), and [the source publication-date view](../integrations/jobs/006_posted_dates.sql) in order, transactionally as the schema owner. Create a dedicated unprivileged login named `nakama_jobs_app`, then apply [the runtime grants](../integrations/jobs/runtime-grants.sql). Configure its pooled TLS connection as the server-only `JOBS_DATABASE_URL`. Reads use views over opportunities, observations and their archived reports. Manual leads, plans and actual events live in separate tables. No replication job or secondary scanner is required.

The owner-only **Job Search Heuristics** tab in Job Search groups canonical discovery and dated manual leads into Monday-start Montevideo weeks. The view keeps unknown dates out of charts, exposes only weekly coverage labels to the runtime role, and uses the current owner profile and the backlog matcher. Apply migration 005 before granting SELECT on the weekly coverage view; until then the app shows historical scan coverage as unknown. No application-stage or ingestion writes occur when viewing stats.

The route and every action require the verified account configured as the Nakama owner. Unknown evidence dates stay empty. Date posted displays the earliest exact source publication date recorded for the lead. Date-only values are preserved; timestamped evidence uses Montevideo time. Relative ages, first sightings and archive report dates are not publication dates. Older databases without the publication view or its SELECT grant still load the backlog with empty posting dates. Date found uses the earliest documented catalogue appearance across linked archived reports, dated non-archival observations and exact structured first-seen dates. Manual entries default to today and accept an earlier discovery date. Both backlog sorts rank all filtered leads before pagination. Date order groups by Monday-start weeks in Montevideo. Résumé order uses the same percentage as the meter, with unscored leads last in both directions. Last source check is the latest dated non-archival status observation and can include an inconclusive check. Current requires an explicitly open observation from today in Montevideo; historical report cards never qualify. Each detail shows the source observations.

Linear handoff is optional. Configure `JOBS_LINEAR_TEAM_ID` and a server-only, team-limited `JOBS_LINEAR_API_KEY` only for the owner's chosen private team. The app rechecks team visibility when the owner submits a title, then uses a stable client-supplied issue ID to recover from interrupted creates. The only content sent is that title. Project and catalogue memberships have no access to this workflow.

The résumé meter compares distinct recognized skills in a role's title, explicit stack and requirements with the skills documented in the signed-in owner's CV. Archived stack sections and manually entered job skills are supported. The expanded meter lists the evidence on both sides. A missing profile or a role without recognized skills has no score. To refresh a CV, run its extracted text through `listedSkills` in [the matcher](../src/features/jobs/resume-match.ts) and replace the corresponding verified owner's `nakama_jobs.resume_profiles.skills` via an owner connection. Store only the skill names. The application role has read-only access to profiles.

## Exploration Lab board rollout — 2026-11-28

The board requires `040_exploration_lab.sql`. The migration adds the To Do stage and a project-scoped checklist table. It preserves prior stage assignments. The application sets To Do on new experiments. The migration runner requires applied filenames to be a prefix of the release manifest. The audit and membership branches have prepared migrations 035–039. If those branches share the rollout target, include their migrations in order before applying 040. Applying 040 first would prevent inserting those earlier filenames later. The Lab reports that it is awaiting a database update on older schemas. Project context exports can still read those schemas.

`tests/experiments.test.ts` covers migration preservation, card stages, checklist membership and confirmed deletion. The authenticated journey in `e2e/experiment-lab.spec.ts` exercises card creation, checklist completion, stage movement, reflection history, retained results and deletion. Use an isolated test project for that journey.

Local verification passed the ten Lab and project-export tests, TypeScript, architecture and generated-contract checks, lint, formatting, the webpack production build and bundle exclusions. A DOM interaction check backed by migrated PGlite exercised creation, movement, checklist completion, reopening, canceling deletion and confirming deletion. The full suite passed 139 of 140 tests. The remaining logs CLI test passed separately when launched with Node’s tsx loader. The sandbox blocked the standard tsx launcher’s IPC socket and the Playwright server and browser. Phone layout, authenticated browser use and hosted rollout remain unverified.

### Mobile workspace verification

PR checks run the production table and board components in Chromium with a Pixel profile and WebKit with an iPhone profile. The matrix covers English and Spanish at 320×640, 360×740, 390×844 and 640×320. It checks touch-target size, visible links, saved answers, long titles, empty lanes, rejected moves and retained selection. Run it locally with `npm run test:mobile` after installing the Playwright Chromium and WebKit engines.

The signed-in project journey, prospect board and Jobs specs exercise the same dimensions with disposable records and the configured development accounts. Use the isolated services described in the harness guide. Browser-engine emulation covers layout and navigation. Physical device and on-screen keyboard observations require a device run.

## Private Finance reports

**Scope.** Local implementation only. The owner can explore daily history at `/finance`. **Published reports** opens the separate weekly, monthly, quarterly and yearly snapshots with earlier periods, revisions, currency and category totals, budget cycles, source status and the pinned category list. The Mac remains responsible for collecting, classifying and aggregating. This change has no bank connection, local database reader, scheduled publisher, automatic backfill or decommissioning step. [Access policy](collaboration.md#personal-finance-access) and [terms](domain.md#personal-finance-reports) apply independently of project permissions.

### Opt-in setup

1. Use an isolated, approved PostgreSQL target. The project migration runner does not install Finance. As schema owner apply [the report migration](../integrations/finance/001_reports.sql) followed by [daily history and reference quotes](../integrations/finance/002_daily.sql) in order, each in a transaction. If the first migration is installed, apply only the second and refresh the grants. Use a dedicated non-owner login named `nakama_finance_app` with no inherited privileges and apply [the runtime grants](../integrations/finance/runtime-grants.sql). Verify that ordinary app, Jobs and research roles cannot access the schema. The runtime role can select and insert, so its credentials belong only on the server.
2. Set the server-only `FINANCE_DATABASE_URL` to the dedicated role's connection and `FINANCE_OWNER_USER_ID` to the intended admitted Clerk user ID. Neither value falls back to project, Jobs or administrator settings. Leaving either unset hides the reader. The page checks the owner before querying. Its links disable prefetch.
3. For publishing, use an independent random bearer token of at least 32 random bytes encoded as unpadded base64url, 43–128 characters. The Mac keeps the token. Set `FINANCE_PUBLISHER_SHA256` to the lowercase hexadecimal SHA-256 digest of the UTF-8 owner ID, one LF byte and the token, without a trailing newline. To revoke uploads remove that setting. To rotate it replace the digest and update the publisher. Never put the token in a URL, a command argument, a fixture or a log.
4. Review the complete local category array including unused categories, exact keys, stable UUIDs and budget memberships. Run `npm run --silent finance:taxonomy < reviewed-manifest.json` locally on the reviewed array, outside version control. Set `FINANCE_TAXONOMY_SHA256` to the result. This is a digest of the validated, ID-sorted array, distinct from a fingerprint of legacy names alone. A changed array needs a new review and pin before publishing. Keep IDs stable through renames. Preserve earlier reports and retain the local registry separately.

### Publication contract

The [strict schema and reconciliation rules](../src/features/finance/schemas.ts) and [synthetic examples](../tests/finance.test.ts) define version 1. Send JSON to `POST /api/finance/publications` with the machine bearer token over HTTPS. The endpoint caps the streamed body at 512 KiB. One publication UUID covers up to 16 distinct periods with one classification UUID and one complete approved taxonomy. Use lowercase UUIDs, UTC timestamps with whole seconds and a Z suffix, and local date keys for periods and midnight cutoffs. Only mark the source fresh when the source check reached the cutoff and ran no later than generation. Weekly reports close on Monday. Other periods may be partial. Calendar end remains the next month, quarter or year boundary.

Only aggregate category amounts, currency totals and structured budgets are accepted. Use unsigned decimal strings with at most 16 whole digits and six fractional digits. Values are reconciled in integer millionths. Provide one direct breakdown per currency. Budget components justify the used amount within the stated cycle. Calendar components must match the report's direct category amounts for that group. Payday cycles can remain open. Nakama can validate the arithmetic but cannot verify the underlying ledger. Raw rows, arbitrary notes, account fields and category descriptions have no storage path.

A successful response returns the receipt. Recover it with the same credential at `GET /api/finance/publications/{publicationId}/receipt` after an uncertain result. A retry with the same ID and equivalent content returns the original receipt. A new check can reference an unchanged revision without rewriting it. A changed report must give its current report ID as `previous_id`, or null for the first revision. The server serializes publication per owner in one transaction, rejects older cutoffs and stale updates, and derives the current version from the highest revision. Old receipts and report revisions remain readable under the same access policy.

| Response | Meaning |
| --- | --- |
| 400, 413, 415 | Invalid report or arithmetic, excessive bytes, or unsupported encoding or media type |
| 404 | Missing publisher authorization or unavailable receipt |
| 409 | Conflicting reuse of a publication ID or a stale revision. Reconcile against acknowledged receipts |
| 422 | Category manifest differs from the approved version |
| 503 | Configuration or storage unavailable. Check for a receipt before retrying a write |

### Mac historical backfill

Version 2 uses the same authenticated POST and receipt routes. The [offline preparer](../scripts/finance-prepare.ts) takes **only aggregates** from the Mac. The [executable contract](../tests/finance-history.test.ts) covers three years, corrections and interrupted runs. This example is synthetic.

```json
{
  "schema_version": 2,
  "publication_id": "10e45b79-ce82-4a77-a6ec-166baa517080",
  "classification_version": "17ce67fc-7006-424e-bbad-1b9e235bd141",
  "generated_at": "2024-09-07T04:00:00Z",
  "source_checked_at": "2024-09-07T03:30:00Z",
  "timezone": "America/Montevideo",
  "taxonomy": [{
    "category_id": "8e109aa7-0604-4e48-bab3-241ee5335802",
    "legacy_key": "Example",
    "display_name": "Example",
    "lifecycle_state": "active",
    "parent_category_id": null,
    "budget_parent_category_id": null
  }],
  "days": [
    {"date": "2024-09-04", "coverage": "covered", "previous_id": null, "currencies": [
      {"currency": "UYU", "purchases": "403.67", "categories": [
        {"category_id": "8e109aa7-0604-4e48-bab3-241ee5335802", "purchases": "403.67"}
      ]},
      {"currency": "USD", "purchases": "0", "categories": []}
    ]},
    {"date": "2024-09-05", "coverage": "covered", "previous_id": null, "currencies": [
      {"currency": "UYU", "purchases": "0", "categories": []}
    ]},
    {"date": "2024-09-06", "coverage": "missing", "previous_id": null}
  ]
}
```

1. On the Mac reconcile each available completed day in local time. Check the source at or after the next midnight and before or at generation. Publish direct category totals separately per covered currency. Include an explicit zero for a verified zero. Omitted currencies and unreported dates remain unknown. An explicit missing day can withdraw a prior observation. Never send merchants, transactions, accounts, notes, balances or raw exports.
2. Keep private input, prepared files and receipts outside the checkout. Use the entire reviewed taxonomy. Use one new publication UUID per export and keep the same classification UUID until the classification changes. Validate with `npm run --silent finance:prepare < "$PRIVATE_DIR/daily.json"`. Package with `npm run --silent finance:prepare -- --out "$PRIVATE_DIR/new-batch" < "$PRIVATE_DIR/daily.json"`. The output directory must be new. The preparer rejects invalid days, sorts chronologically, splits by calendar year and 512 KiB, and writes private JSON files with deterministic publication IDs. It never connects to a bank, database or publisher.
3. After activation, the Mac publisher sends each file verbatim to the POST route and stores each returned receipt locally. A file is atomic and contains up to 366 dates from one year. For an uncertain outcome, look up its receipt before deciding to resend. Resume from the first unacknowledged file. A receipt confirms persistence only. Compare covered dates, currencies and totals to the local report before accepting the backfill.
4. Fill gaps and send late arrivals or reclassifications with a fresh publication UUID. Provide the current report ID for each revised day as `previous_id` and include every covered currency for that day. Omission of a day leaves that day unchanged. A stale change fails the whole batch. Historical revisions keep their pinned labels.

### Spending history and currency

Quick ranges end at the latest submitted date. Choose a month and year, open the date control for a calendar quarter, year or two inclusive dates, drag over points to zoom, or pan using the overview. Time grouping is independent of the selection. Weeks start on Monday. The first and last buckets clip to the requested dates. Averages use covered days and comparisons require two complete equal-length ranges. The seven-point mean only appears across consecutive fully covered intervals. The cumulative curve carries recorded spending across gaps and leaves uncovered intervals blank.

Area and single bars support totals, average, peak and cumulative measures. Stacked and isometric views use totals so that category amounts add to the period total. Choose a point, segment or column for its amount and breakdown. Keyboard arrows select dates and, in 3D, category rows. The isometric chart pages through up to 31 intervals and eight categories at a time while keeping the scale and period totals consistent. The 3D rows and legend run from the lowest average column height in front to the highest in back. Average height uses nonzero columns across the selected range at the current grouping and currency. This keeps occasional tall purchases toward the back. Transparent faces and category highlighting help reveal overlapping columns. Other views can show the whole range at once. A click on a weekday shows its covered count, average and total. Full screen opens within the browser and Escape returns to the same selection.

Native currencies stay separate. UYU → USD uses [Banco Central del Uruguay historical quotes](https://cotizaciones.bcu.gub.uy/wscotizaciones/servlet/awsbcucotizaciones?wsdl), instrument 2222, field `TCC` in UYU per USD. Nakama requests whole public months after publication without sending account or spending data. Quotes are stored separately by date. Divide daily UYU by the same day's quote, or the most recent preceding quote no more than seven days old. No forward lookup. A positive amount with no usable quote produces a gap. A verified zero needs no quote. Selecting a day shows the quote and actual quote date when available. Combined mode requires both UYU and USD coverage and adds native USD once. Computation uses integer millionths with a rounding remainder allocated across categories. Chart geometry uses approximate coordinates and selection reads the underlying numbers.

Quote loading is independent of the receipt. If background work times out or the service is down, the server operator can populate public months with `npm run finance:rates -- 2024-08 2024-09` using the dedicated `FINANCE_DATABASE_URL` in the environment. Include the preceding month for early dates. This command reads only the public quotation cache and inserts missing observations. It does not republish any spending. Refresh the page after loading quotes.

### Verification and rollout

Run `node --import tsx --test tests/finance*.test.ts` for synthetic contract, access, rollback, retry, history and SQL grant tests. `make verify` includes these and the production build. The Finance stories cover synthetic history, stacked and isometric views, coverage and rate gaps, weekly data, a Spanish category list and empty states. Use synthetic data for all browser checks. Test signed-out, admitted nonowner, administrator and financial owner access with isolated Clerk accounts before release. Confirm the actual database grants, backups, restore, retention, log redaction and reporter parity before any real publication. Disabling the publisher and reader configuration leaves the stored revisions intact.
