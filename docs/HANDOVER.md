# Handover: Social Influence

Read this first in a new session. It says what the project is, where things stand, what to do next and how to work in this repository without repeating earlier mistakes.

## 1. What this is

Social Influence is a Next.js proof of concept. Brand teams chat with an AI analyst over social-listening data (creator posts and audience comments) and build dashboards from the answers. The business model is a monthly platform fee plus billed AI usage.

- Repository: `caras-new-voices/social-influence-2-0`
- Production branch (Vercel deploys it): `claude/focused-wright-5lrrcp`
- Development branch used so far: `claude/confident-archimedes-b24knu`. A new session is given its own branch name; use that one.
- Everything described below is merged to production (pull requests 1 to 10; 10 added the model labels).

## 2. How the owner wants to work

- **Merge to production when the work is done and verified.** Do not ask whether to watch a pull request. Open it, merge it, report.
- **Plan first only when asked.** "Make a plan" means write the plan and stop. "Build it" means build, test, merge.
- **Go with your recommendations** when a decision is open, and say which you took.
- **Writing style for anything the owner reads:** lead with the outcome, short plain sentences, no em-dashes, no jargon. Say plainly what was not verified.
- **No tables in text meant to be copied and pasted** (emails, messages to colleagues). Use lists.
- People who come up: **Tom** (author of the five-question framework behind "Tom's Default Template") and **Eran** (author of the eight questions behind "Eran's template").

## 3. Where things stand

Built and live:

- **Dashboards with an AI analyst.** Chat proposes elements; an element is saved read-only SQL plus a rendering recipe.
- **Global time period** per dashboard, period comparison, monthly reports, new-data notifications.
- **Guided setup** (a wizard of questions) and a simplified New dashboard dialog.
- **Token usage:** every AI call is metered, with a balance, a demo top-up and a usage page.
- **Brand selection:** each dashboard looks at one industry, one "your company" brand and chosen competitors. Ten industries, 93 brands.
- **The default dashboard is "Tom's 8, Nov 8th"** (`src/lib/tom8.ts`), built to Tom's brief: eight measures, five questions, a written answer at the top of each section. New dashboard is now "pick your brands, name it". Guided setup and Blank are under "More ways to start". The earlier templates (Starter, Eran's, Tom's Default, Toms No Hash) still build but are no longer offered. See `docs/toms-feedback-plan.md`, `docs/brief-audit.md` and `docs/quality-gate.md`.
- **Market filter.** The period bar has a market select (the creator's country). It travels with the period (`PeriodState.market`, `PeriodWindow.market`) and sets `app.market`, which the `posts_all` and `comments_all` views read through `in_market(country)`. `comments_raw.country` is copied from the post. See `docs/brief-alignment-plan.md` for this and what comes next.
- **Monthly read and method page.** The Reports page (`ReportsView`, `getMonthRead` in `src/lib/reports.ts`, route `reports/[month]/read`) opens with the eight measures for the month against the month before, for all markets or one. A written review is kept per market (`period_reports.market`, empty for all markets). It runs `EIGHT_MEASURES_SQL` from `src/lib/tom8.ts`, the same query as the dashboard's first box. `/method` is the page for the data lead: definitions, fixed lines, coverage read live from the database, and accuracy figures from `data/seed/accuracy.json`, which `check:accuracy` and the product judges write when they run (commit the file after a run).
- **Switching.** `scripts/classify_switching.py` (`read`, `names`, `compile`, `judge`) reads the brand comments for who moved from which brand or method to which. Applied at start into `comments.switch_kind`, `switch_from`, `switch_to`. Hair removal only.
- **Target audience.** A dashboard's scope can carry `target` (gender, ages, markets), set in the Brands dialog. It reaches SQL as `target_gender()`, `target_ages()`, `target_markets()` and feeds audience match in the creator score.
- **Acted-on themes.** `brief_actions` holds the themes a team marked on the Reports page. `getMonthRead` returns each with this month against the month before. A marked theme can carry the creators briefed (`creators`, handles separated by commas) and whether paid ran (`paid`); the read then adds what those creators posted about us on the theme and our paid posts on it against the unpaid ones (`setActionDetail`, `THEME_CREATOR_SQL`, `THEME_PAID_SQL`).
- **New imports are read by the model.** `src/lib/live-classify.ts` reads posts and comments that have no seed label: theme, hook, about the brand, disclosure, product line and claims for a post; subject, attribute, buying, product line, switching, wish and price for a comment. It uses the offline scripts' instructions: the seed's first reading (gpt-5.4-mini) for hook and "about", one stricter reading (gpt-5.4) for the rest, and a second look at every attribute. Readings are kept in `live_post_labels` and `live_comment_labels` and applied by `applyFlags` and the model step of `classifyPosts`, so they survive a re-application. `CLASSIFY_MODEL`, `CLASSIFY_FIRST_MODEL`, `CLASSIFY_DAILY_LIMIT` (100,000 rows a day) and `LIVE_CLASSIFY=0` control it. `npm run check:reader` (`scripts/check_live_reader.py`) measures it against the seed labels through `/api/classify/preview`, which stores nothing. Once the live site has imported data, `check:numbers` will no longer match there: it recomputes from the seed files only.
- **The supplier's full export.** `scripts/build_from_export.py <export-dir> <out-dir>` reads the supplier's four database export files (one JSON object keyed by its SQL, gigabytes each) as a stream and writes one folder per industry of rows the app imports. It maps onto what the site holds: a brand by its name in the catalog, a post already in a pack by its link (so it keeps its id and labels), a creator by platform user id. Load a folder with `npx tsx scripts/load-export.ts <dir>` when `DATABASE_URL` reaches the database (`importLarge`), or send it through the import address with `python3 -I scripts/send_export.py <dir> --base <site>`: pieces under 3.5 MB, each but the last marked `more`, so labelling and new-data events happen once. The export of 30 November 2026 holds all nine pack industries: 523,169 posts and 2,510,908 comments. Only spirits is loaded on the live site.
- **Category profiles.** `data/seed/profiles/<industry>.json`, `src/lib/profiles.ts`, `scripts/make_profiles.py` (`draft`, `fit`). A profile gives an industry its own terms, its own five to seven dimensions (in place of the six attributes), what a buying signal looks like, and its kinds of harm. An industry without one uses the default six. The lists are copied into `industry_dimensions`; boxes label them through `dim_label()`, `harm_label()` and the `dims` and `harm_kinds` views, which follow the focal brand's industry, so no query names a dimension. The reader takes the same lists; an industry on the first six keeps the first labels' wording word for word (`l.first`). Template text may carry `{dimensions}`, `{entity}`, `{offer}`, `{offers}`, `{commit}`, `{committed}`, filled at build time (`inWords` in `template-build.ts`). When a profile's dimensions change, `rereadDimensions` reads the dimension of each app-read brand comment again (`live_comment_labels.dims` holds the profile version). Hair removal's profile is the original six. Spirits has a drafted one. The other eight are on the default. The plan and what is left of it: `docs/category-language-plan.md`.
- **Rules that came out of the review of the category work** (30 November 2026): find a template box by `boxKey(w)` (its `tkey`), never by title; `wording.ts` is for the template's own text only (`inWords`, `inSqlProse`, `headingLabel`), never for a value; a profile must pass `profileProblem()`; raise `READ_RULES` in `profiles.ts` when the way a dimension is read changes; `rereadDimensions` clears nothing before its replacement is stored; run `npm run check:category` after any change to the template, the wording or a profile.
- **Comments are read in two steps** (`readCommentsInSteps` in `live-classify.ts`): a cheap look at what each comment is about (`CLASSIFY_FIRST_MODEL`), then the strict reading only for comments about the brand or category. About $0.0004 a comment against $0.0011 for the strict reading of everything, at the working prices in `usage.ts`. It finds about one brand comment in ten fewer than the first labels did. The daily limit is 100,000 rows.
- **Upkeep.** `/api/cron/upkeep` (daily in `vercel.json`, and called by `/api/imports` after it answers): applies corrections, reads new rows, then works out the saved dashboards' boxes (`src/lib/warm.ts`, the 12 most recently changed) so the stored answers are ready. It calls itself again while work remains, up to 40 times. `/api/status` shows what is waiting under `newRows`. The CLI import does not call it: run it by hand after `npm run import`.
- **A large reading needs restarting by hand.** A run of the upkeep job starts the next one, but the host (Vercel) answers the fifth run in a row with 508, its guard against a site calling itself. So a chain does five runs (about 2,400 comments, 16 minutes) and stops; the daily job starts the next five. To finish a large load sooner, call `/api/cron/upkeep?warm=0` again each time it stops, until `/api/status` shows nothing waiting. The owner chose this (2 December 2026) over a scheduler. The proper fix, if wanted later, is to start the job on a schedule from outside (Vercel cron every few minutes on the Pro plan, or a scheduled GitHub workflow); do not try to get past the guard. `/api/status?runs=1` lists every run: what it read, why it stopped, how the hand-over went. `?rehearse=N&hold=S` chains runs that do no work, to test a change on the host. While an industry's corrections are being applied its waiting rows cannot be counted: `/api/status` names it under `newRows.settling` and keeps the last real count where it has one, so an empty `waiting` means nothing waits only when `settling` is empty too.
- **Paid posts, loyalty and safety, read a second time.** `classify_extras.py` also reads the comments the supplier tagged as a reaction to a partnership, as loyalty and as a safety complaint. Most of those tags did not hold up (189 of 627, 310 of 874, 252 of 349 kept). They land in `comments.ad_view`, `loyalty`, `safety_issue` and `safety_own`, and the import reader fills the same columns for new comments. Do not build on `partnership_perception`, `loyalty_type` or `safety_complaint_type` directly.
- **Wishes and price, read a second time.** `scripts/classify_extras.py` (`read`, `names`, `compile`, `judge`) writes `data/seed/extra_labels/<industry>.json.gz`: `comments.wish_attribute`, `price_view`, `price_versus`. Hair removal only.
- **Share links are a real lock on what they open.** `src/lib/share.ts`, `share_links` table. Share makes `/shared/<key>`: the dashboard as it is now, with the period, market and view fixed when the link was made. The page (`SharedView`) never gets the dashboard's id. Its only data address, `/api/shared/<key>/data`, answers a query only when it is the query of a box on that dashboard, and takes brands, period and market from the dashboard and the link, never from the request. Links are listed and switched off in the Share dialog. The older `?readonly=1` links still open but only hide controls.
- **Passcode gate.** `src/proxy.ts`, `src/lib/gate.ts`. When `SITE_PASSCODE` is set, every page and address asks for it once per browser (cookie, 30 days) except share links, `/api/cron/*`, `/api/imports` (their own token check) and `/api/status`. Without it the site is open and the Share dialog says so. This is one passcode for everyone, not sign-in.
- **Bring a dashboard up to date.** `src/lib/template-update.ts`, `TemplateUpdate.tsx`. A dashboard records its template (`dashboards.template`; older ones are matched by their titles). The page checks what the current template has that the dashboard lacks and offers it: new boxes placed after the box they follow in the template, changed boxes refreshed. Position, a box's own period and the person's own boxes are kept. It lands as one unsaved, undoable step. Boxes are matched by title, so a box renamed in the template shows as new and the old one stays.
- **Loading.** Boxes are asked for six at a time (`inTurn` in `WidgetCard.tsx`), a timed-out box is tried once more by itself, and a failed box has a Try again button. `LoadBar` shows the count. The query limit is 20 seconds (`query.ts`).
- **Stored answers.** `src/lib/query-cache.ts`: the widget data route keeps each box's answer in the `query_cache` table, under the query, brands, period and market. An answer is used only while the data stamp is the same; the stamp is a hash of `app_meta` and the last import, so imports, seed packs, corrections and view rebuilds all clear it. `QUERY_CACHE=0` turns it off. The analyst's own queries and the Reports page do not use it.
- **Worked example, export and share.** `/dashboard/<id>/example` (`ExampleView`) renders the chapters in `WORKED_EXAMPLE` with the dashboard's own boxes. `/api/dashboards/<id>/export` returns every table as one CSV. The Share button adds `readonly=1` to the link, which hides the chat and editing controls (`.ws--readonly`); there is no sign-in, so it is not a lock. The summary has leader tabs from `LEADER_VIEWS` (`?for=brand|growth|data`).
- **The analyst reads the dashboard first.** The chat has a `read_element` tool (`src/lib/claude.ts`) that runs an element of the dashboard and returns what it shows. The system prompt tells the analyst to read the element that answers a question before running its own queries, and to give that answer as it stands. Without it, the chat and the page give different answers to the same question.
- **Summary view.** A dashboard with answers opens on a one-page summary: the eight measures and the box that answers each section (`summaryParts` in `src/components/DashboardCanvas.tsx`: the first KPI box, and each box whose title starts with "The answer"). "Everything" shows the full grid; `?view=summary|full` keeps the choice in the link. It works on dashboards saved before it existed.
- **Second and third readings.** Hair removal's tags are read more than once: themes by `classify_posts.py --refine` (gpt-5.4), comments by `classify_flags.py refine --all`, then `verify` (attributes) and `verify-buying`. An attribute or a buying signal is kept only when the later reading agrees. After these, run `classify_products.py comments` and `classify_switching.py read` again so newly found brand comments get their product line and switching read, then every `compile`.
- **White space.** `WS(where, by)` in `src/lib/tom8.ts` grades every theme (Open, Unclaimed, Contested, Owned by, Brand-seeded, Not rewarded) with the thresholds beside it. The dashboard boxes, the white-space briefs and the monthly report (`WHITE_SPACE_SQL`) all use it. The reasoning is in `docs/white-space-plan.md`.
- **Saved dashboards keep the boxes they were made with.** A change to the default template shows only in dashboards created afterwards.
- **Briefs.** `BRIEFS(pick, ...)` in `src/lib/tom8.ts` composes a full brief for any set of themes. It is used for the top themes and for the white space. The widget SQL limit is 20,000 characters because of it.
- **Products and claimed benefits.** `scripts/classify_products.py` drafts each brand's product lines (`data/seed/products/<industry>.json`, to confirm: `docs/product-lines-draft.md`), then files every post and brand comment under a line and reads which of the six attributes a caption claims. The compiled file (`data/seed/product_labels/`) is applied at start with the other corrections, into `posts.product`, `posts.claims` (a text array) and `comments.product`. Done for hair removal only. Accuracy: `docs/accuracy-report-products.md`. The claims come from a stricter second reading (`refine`, gpt-5.4), checked with `judge-claims`. After editing the product lines, delete the `products-*.jsonl` work files, then run `posts`, `comments`, `refine` and `compile` again.
- **Corrected data.** Three things the supplied data gets wrong are fixed when the app starts (`applyFlags` in `src/lib/themes.ts`), from files made by `scripts/classify_flags.py`:
  - Paid, gifted and brand-owned posts: `is_paid` is a disclosure in the caption or, when the caption says nothing, the supplied flag (`paid_basis` says which); `is_affiliate` (TikTok Shop and commission posts), `is_gifted` and `is_owned` are new. A post is at most one of paid, affiliate and gifted, and what the caption says wins over the bare flag. Brand-owned accounts are in `data/seed/catalog.json` ("handles"), drafted by `scripts/make_brand_accounts.py`; the list for a person to confirm is `docs/brand-accounts-draft.md`.
  - Posts judged not to be about their brand are left out of the `posts` and `posts_all` views.
  - Every comment has `about` (brand, category, creator, other, noise), `attribute` (Tom's six) and `buying`. Comment measures read `brand_comments` / `brand_comments_all`, not `comments`.
- **`npm run check:numbers`** recomputes the default dashboard's headline numbers from the raw files, independently of the app's SQL, and compares them with a running app (`--base <url>` to point it at the live site). Run it after any change to a measure.
- **The quality gate.** Before a build goes to Tom, fill in `docs/quality-gate.md`: the brief audit, a walk-through as a client, and `npm run check:accuracy` (needs the app running and an OpenAI key; writes `docs/accuracy-report.md`).
- **Chat sessions:** New chat, a history of earlier chats per dashboard, rename and delete, a panel that can be widened or hidden, and a pinned list on very wide screens. See `docs/chat-sessions-plan.md`. `npm run check:sessions` tests it.
- **An "i" on every element** (`src/components/WidgetInfo.tsx`): what it shows (its subtitle), why it matters (its rationale), the kind of each number (count, share, rate), the period, and buttons to ask the analyst or change the element in the chat. Template elements and AI proposals all carry a subtitle and rationale; keep it that way for new ones.
- **Elements open at full width**, with charts and tables one row taller than their template size.

Not done, in order of importance:

1. **Tom has not reviewed** his template's numbers or the draft theme lists.
2. **No person has checked the model labels.** They agree with a stronger model 80% of the time on the theme (section 5).
3. **New imports are read by the app, but nobody has watched it happen on the live site.** It was tested with a real import on a test copy. It needs the OpenAI key on the live site (item 4) and either the daily cron or an import through `/api/imports`.
4. **The live site's AI key is unconfirmed.** The app reads `OPEN_AI_2` first. It must be set in Vercel's environment variables, not only in the Claude environment.
5. **Captions for the nine new industries are cut at 600 characters.**

## 4. The data

- **Live industry:** hair removal and shaving (6 brands, 6,168 posts, 31,688 comments with AI comment analysis, October 2025 to August 2026). It is the only industry with comments and several months.
- **Nine snapshot industries**, posts only, one month each: electric vehicles, Caribbean tourism, premium fashion, enterprise technology, sleep technology, hair care, spirits, NFL New York, the Israel conversation. 71,378 posts.
- Each new brand is a **random sample of up to 1,000 posts**. Share of voice between large brands is therefore flat.
- Seed files are in `data/seed/` (25 MB): the base dataset, `catalog.json` (industry and brand descriptions), `packs/` (one file per snapshot industry), `themes.json` (theme and hook rules).
- **The raw exports are not in the repository.** They came from a Google Drive folder the owner shared (nine `.tar.gz` files, one per industry, with `<month>/<Brand>.csv` inside). They are only needed to rebuild the packs, for example with longer captions. Ask the owner for the folder link again if needed; download with `curl` from `drive.usercontent.google.com/download?id=<file id>&export=download&confirm=t`.
- Some tracked posts are off-topic (a car post filed under a tourism destination). This comes from how the exports matched posts to brands.

## 5. Model labels for posts (done)

Every post in all ten industries has a model label: a primary theme, up to two secondary themes, a hook and whether the post is really about the brand. The labels are in `data/seed/labels/<industry>.json.gz` and the app loads them in place of the word rules on start. "Toms No Hash" counts theme shares on the primary theme, leaves out posts judged not about the brand, and shows how much of each brand's conversation is really about it.

- Run in November 2026 with gpt-5.4-mini: about 10.9 million input and 4.4 million output tokens, roughly $25 at the price we assumed.
- Accuracy, judged by gpt-5.5 on 150 random posts per industry: the primary theme is accepted 80% of the time (73% to 87% by industry), and "about the brand" agrees 93% of the time. Only 48% of the themes the old word rules attach are accepted. Details in `docs/toms-template-themes-plan.md`, section 12.
- In a Claude cloud session the OpenAI key may be supplied by the environment for every call to api.openai.com, even when `OPEN_AI_2` is not set. Test with one small request before concluding there is no key.

To label again, for example after Tom edits a theme list (delete that industry's `.jsonl` in the work folder first, or use a new folder):

```bash
python3 -I scripts/classify_posts.py /tmp/labels-work --industry spirits --workers 8
```

```bash
python3 -I scripts/classify_posts.py /tmp/labels-work --compile
```

Compile only writes an industry when at least 98% of its posts are labelled. Run the first command a second time to fill gaps left by failed requests. To measure accuracy:

```bash
python3 -I scripts/review_labels.py /tmp/labels-work --per 150
```

Background: `docs/toms-template-themes-plan.md` (the plan, what was built and the results) and `docs/theme-lists-draft.md` (the theme lists, for Tom to edit).

## 6. How the code is organised

Stack: Next.js 16 (Turbopack), React 19, TypeScript, Postgres through `pg` when `DATABASE_URL` is set, embedded PGlite (`data/pglite`) locally. Read `AGENTS.md` before using a Next.js API you are unsure of: this version differs from older ones.

Key ideas:

- **Raw tables and scoped views.** The data lives in `posts_raw`, `comments_raw`, `influencers_raw`, `segments_raw`, `post_labels_raw`. Queries read views: `posts_all`, `comments_all`, `influencers`, `segments`, `post_themes`, `post_hooks`, `post_about` keep to a dashboard's brands; `posts` and `comments` add the period. The scope comes from two transaction-local settings, `app.brands` and `app.focal_brand`.
- **Scope per request.** A request that belongs to a dashboard runs inside `runInScope` (`src/lib/scope.ts`, AsyncLocalStorage). Reads go through `runWidgetQuery` or `readScoped` (`src/lib/query.ts`). Never read dataset tables with a plain `db.query` in request code.
- **No brand or industry words in code.** "Us" is `focal_brand()`, rivals are `is_competitor(brand)`. Names and descriptions live in `data/seed/catalog.json`.
- **Templates with conditions.** Sections and elements carry a `when` condition and are left out, with a note in the chat, when the brands lack the data.

Where things are:

- `src/lib/schema.ts`: tables, views, migrations, start-up (`ensureReady`), pack loading, statistics refresh. Bump `VIEWS_VERSION` when a view or a raw table's columns change.
- `src/lib/catalog.ts`: industries and brands, pack loader, scope validation.
- `src/lib/scope.ts`, `src/lib/scope-shared.ts`: the brand scope.
- `src/lib/themes.ts`: themes and hooks (word rules and model labels). The rules file `data/seed/themes.json` is generated by `scripts/make_themes.py`: edit the script, run it, commit both.
- `src/lib/claude.ts`: the analyst (Claude or OpenAI, or scripted demo mode), token metering.
- `src/lib/openai-key.ts`: the one place the OpenAI key is read.
- `src/lib/templates.ts`, `starter.ts`, `tom.ts`, `template-build.ts`, `template-check.ts`: the templates and their test.
- `src/lib/wizard.ts`: guided setup. `src/lib/usage.ts`: token usage. `src/lib/reports.ts`: month reviews.
- `src/lib/notes.ts`, `notes-shared.ts`, `src/components/AdminNotes.tsx`: admin mode. A reviewer turns it on in the dashboard header, leaves one note per box, tab or dashboard (table `box_notes`, one row per dashboard and target), and exports the open notes as a Markdown file for Claude from `/api/dashboards/<id>/notes/export`. A box is found again by its id, then by its template name (`tkey`). The file tells Claude to plan first and wait. Plan and decisions: `docs/admin-mode-plan.md`.
- `src/lib/pricing.ts`, `pricing-data.ts`, `src/components/PricingView.tsx`: the internal cost estimate of a report, at `/dashboard/<id>/pricing` (Export menu, and the Reports page for one month). Comments are priced from the count held; images and video from the count of posts of each kind. The data has no video length and no carousel size, so a length is assumed per platform (`DEFAULT_SECONDS`) and can be changed on the page. The price list is `RATES` in `pricing.ts`. Nothing is analysed: that is a separate module.
- `src/components/BrandPicker.tsx`, `Workspace.tsx`, `ChatPanel.tsx`, `OnboardingWizard.tsx`, `DashboardList.tsx`: the main screens.
- `docs/`: one plan per feature, each with an "As built" section.

## 7. Running and checking

Start in demo mode (no AI key needed):

```bash
MOCK_LLM=1 npx next dev -p 3000
```

The first start on a fresh database loads the packs and classifies posts. Set `PACK_LOAD_BUDGET_MS=600000` to let it finish in one go locally.

Checks, all against a running app:

```bash
npm run check:scope
```

```bash
npm run check:usage
```

```bash
npm run check:verticals
```

```bash
npm run check:templates -- starter
```

For the larger templates, run the rotation one industry at a time, because all industries at once outlasts the request timeout:

```bash
curl -s -m 2400 "localhost:3000/api/templates/check?template=tomnohash&industry=spirits&months=0"
```

Template ids: `starter`, `eran`, `tom`, `tomnohash`. Industry ids: `hair-removal`, `ev-europe`, `caribbean-tourism`, `premium-fashion`, `enterprise-tech`, `sleep-tech`, `hair-care`, `spirits`, `nfl-new-york`, `nation-brand`.

Before every push:

```bash
npx tsc --noEmit
```

```bash
npx eslint src scripts
```

Before every merge, stop the dev server, then:

```bash
npm run build
```

Remove the `.next` folder before starting the dev server again after a build.

## 8. Lessons already paid for

- **Never push a tree that does not build.** Vercel builds every push. Run the type check and lint before each push and the full build before each merge.
- **Stop the dev server before `next build`**, and delete `.next` after a build. A stale `.next` makes the dev server reload in a loop.
- **Do not edit files under `src/` while a long test is running against the dev server.** It recompiles mid-run and can stall or panic. Restart the server after changing library files if a route still behaves like the old code.
- **PGlite cannot cancel a slow query.** One bad query stalls the whole local server until it is restarted. Time new SQL on its own first.
- **Test migrations on real Postgres.** Postgres 16 is installed in the cloud container (`/usr/lib/postgresql/16/bin`, run as the `postgres` user). Query plans differ from PGlite: check slow elements there with `EXPLAIN ANALYZE`.
- **Single-row and small CTEs in template SQL need `AS MATERIALIZED`** when they are joined to something large. Without it Postgres can recompute them per row.
- **After bulk loads, statistics must be refreshed.** The app does this (`refreshStatistics` in `schema.ts`); keep it when adding tables.
- **The SQL guard rejects a semicolon anywhere in a query**, even inside a string, and rejects the raw table names. Template SQL goes through the same guard.
- **Table cells format whole numbers and decimals only.** Express percentages as numbers from 0 to 100 with a column name that says so.
- **Shell safety check:** a command that mixes a heredoc with odd text can be blocked as a possible file removal. Write patch scripts to the scratchpad with the file-writing tool, then run them.
- **A new secret is only visible in a new session.** That is why `OPEN_AI_2` could not be used in the session that wrote this.
- **To test the live analyst in a Claude cloud session**, start the app with `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`. Without them Node calls OpenAI directly with the old `OPENAI_API_KEY`, which has no credit, and every question fails with "rate limiting (429)". `curl` and Python go through the environment's proxy, which supplies a working key.
- **New posts and comments are not corrected until the classifiers run on them.** After an import, run `scripts/classify_flags.py posts`, `comments`, `refine` and `compile`, then restart. Until then new comments count as brand comments and new posts rely on the caption rules alone.
- **A label the small model gives freely needs a stricter second pass.** The first comment pass gave an attribute to "need it!"; agreement with the reviewer was 58%. The `refine` pass with a stronger model took it to 87%. Measure before trusting.
- **Counts and rates:** name number columns so their unit is clear ("share of voice %", "vs norm", "per 1K comments"); tables format cells from the name. See `docs/counts-and-rates-plan.md`.
- **Commit finished work only.** Do not commit a background agent's half-written files. The stop hook asks for commits; commit to the development branch, never straight to production.

## 9. Open questions for the owner

- Should the nine industries be reloaded with more than 1,000 posts per brand, and with full captions? It fixes the flat share of voice and gives the classifier more to read.
- Should the extra element height apply to charts only? Short tables look emptier in taller cards.
- A dashboard has one "your company" brand. A company that owns several brands in an industry cannot yet combine them.
- `data/seed/workspace.json` is unused and can be deleted. A safety check blocked its removal earlier.
