# Quality gate

Fill this in before any build goes to Tom. It is his three checks, written down. A build that fails a check either gets fixed or goes with the failure stated here in plain words.

## This build: "Tom's 8, Nov 8th", 18 November 2026

### 1. Does it answer the brief?

Full audit: `docs/brief-audit.md`.

- Of the brief's 39 sub-questions: 24 answered as specified, 9 answered with a stated approximation, 6 not possible on this data.
- All eight measures are there. Earned share is the brief's for the first time (neither brand-owned, nor paid, nor gifted). Creator score leaves audience match unscored.
- Each of the five sections ends in the output the brief names, as a written answer at the top.
- Not possible yet: the Culture lens (3 sub-questions), benefits nobody claims, "are we saying what people value", and launch reads. The dashboard says so in its closing note.

### 2. Does it make sense in the client's shoes?

Walked as a head of product on a Venus dashboard (hair removal) in a browser, section by section.

- New dashboard is two steps: pick the brands, name it. No questions to answer first.
- Every box names its measure and its base in the title or subtitle. Every chart has a line above it saying what its numbers measure. Tiles and table columns say whether they are a count, a share, a ratio or a rate.
- One vocabulary: engagements (a count), engagement rate (a percentage of reach), engagement vs norm (a ratio).
- Each section opens with "The answer", so the reader gets the conclusion before the tables.
- Changed after the walk: "Hooks we under-use" was twelve stacked colours and could not be read, so it is now a table sorted by the gap. "What the copy should say" showed jokes about adverts, so it now takes only comments about a product attribute. "What stops people buying" was one comment per row, so it is grouped by attribute. Creator scores bunched at 100, so the score now uses ranks and counts for less with few posts.
- Still weak: "Who people compare us with" lists names as commenters wrote them ("Laser", "Männerrasierer"), so it mixes brands and methods. "Rewarded, and no brand owns it" is often empty of open themes when few brands are tracked. Both are honest, neither is impressive.

### 3. Is the analysis accurate?

Reports: `docs/accuracy-report.md` (all ten industries) and `docs/accuracy-report-hair-removal.md` (the last hair removal run, after the final fixes), written by `npm run check:accuracy`. A stronger model (gpt-5.5) judges samples blind. The pass mark is 90%. This is agreement with a model, not a human check. I read the disagreements for hair removal by hand. The same check gives slightly different numbers each run (about 3 points either way), because the reviewer is not perfectly consistent.

Tom's own examples, on hair removal:

- **Paid versus organic.** Was: 3% of Venus posts flagged paid, against 18% disclosed in captions. Now: paid status agrees with the reviewer on 97% of a random sample, and 96% of posts we show as paid carry a disclosure.
- **"Creators we have never paid".** Was: 14 of the top 20 for Venus had a paid marker in a caption. Now: none of the top 20 has a paid or gifted marker. With the reviewer also asked to catch giveaways and undisclosed campaign posts, it questions 4 of Venus's 20 (80%), 2 of Philips OneBlade's (90%), 1 of Wilkinson Sword's (95%) and none for Estrid, Veet and Mercadona. The Venus four are campaign posts with no disclosure at all ("alongside Gillette Venus" at a store opening). **A partnership nobody discloses still looks earned.** That is a limit of reading captions.
- **"Questions nobody answered".** Was: mostly "where's your hat from". Now: 95% to 100% are about the brand or product, by brand.
- **Comment tags about the creator.** Now each comment is read for what it is about. 7,654 of 31,687 are about the brand or category, and only those feed the comment measures.

All checks, hair removal, last run:

- Paid, gifted or neither: 97%. Pass.
- Posts shown as paid: 96%. Pass.
- Posts kept are about the brand: 98%. Pass.
- Buying signals are buying signals: 92%. Pass.
- The right one of the six attributes: 87%. **Just under the mark** (90% on the run before, 58% before the stricter second reading). Most disagreements are judgement calls: is a question about hair growing back thicker "safety" or nothing? Treat attribute splits as indicative.
- Comment is about the brand or category: 89%. **Just under the mark.** The disagreements are mostly bare praise ("Love it", "top") that could be about the product or the creator. We count those as creator, so brand comment counts err on the low side.

Other industries (posts only):

- Paid status passes everywhere (94% to 100%).
- **Posts kept are about the brand: fails in three industries.** Enterprise technology 69%, spirits 82%, the Israel conversation 77%. Their captions are cut at 600 characters and often do not name the brand at all, so neither our classifier nor the reviewer can tell from the caption. Share of voice in those three should not be shown to a client until the captions are reloaded in full.
- Posts shown as paid are under the mark for Caribbean tourism (85%), NFL New York (89%) and the Israel conversation (4 of 5). The misses are mostly discount codes and betting promotions read as paid.

Theme accuracy was measured last week: 78% for hair removal, the lowest of the tuned lists. Tom has not yet reviewed that theme list.

### What ran

- `tom8` template check: all ten industries, 93 brands, no failing element.
- `npm run check:scope` and `npm run check:sessions`: pass.
- Migration tested on Postgres 16 from production's state: the views rebuilt, no post label redone, corrections applied in the first six requests. Every element of the default dashboard ran in under a second.
- Type check, lint and build.

### Further QA after the merge (18 November 2026)

- **The live site.** The upgrade ran on https://social-influence-2-0.vercel.app/ for all ten industries. A dashboard made through the new dialog loaded all 46 boxes with no errors; the slowest took 1.5 seconds.
- **The arithmetic.** `npm run check:numbers` recomputes 180 headline numbers from the raw files without the app's SQL: the eight measures, the per-brand table, the paid mix, the comment rates, the theme table with its status, and the attribute splits. All 180 match the live dashboard, with Venus as "us" and again with Estrid.
- **A person's read, of sorts.** I read 100 Venus posts and 200 Venus comments without seeing our labels first.
  - Posts (paid, gifted, brand-owned or earned): 94 agree, 3 are judgement calls, 3 are wrong. The wrong ones: a laser clinic's "Venus Viva" post kept as a Venus post; a plainly gifted post shown as paid because the platform flagged it; one shown as paid with no disclosure in the part I read.
  - Comments (about the brand or not): 184 agree, 14 are judgement calls, 2 are wrong.
  - Buying signals: all 12 in the sample are right. Attributes: 27 of 31 are right (87%).
- **Code review.** An independent review of the change found nine problems and none in the migration, the dialog or the label mappings. All nine are fixed. The two that mattered: an import that re-sends existing posts would have dropped the caption-based paid correction, and a comment the second reading had not reached would have counted as "no buying signal". Neither had affected the live numbers.
- **A question this raised, and what was done.** The supplied paid flag marks 1,293 of 3,000 hair care posts as paid, about four times what the captions disclose. Almost all are on TikTok and many carry TikTok Shop tags: creators selling the product for commission. The paid mix now has six groups, so nothing is guessed:
  - brand-owned;
  - paid, disclosed in the caption;
  - paid, platform label only (flagged, and the caption says nothing);
  - affiliate or shop (clear shop or commission markers in the caption);
  - gifted (also when the platform flagged it, if the caption says gifted);
  - earned.
  Hair care now reads 37% earned, 13% affiliate, 12% gifted, 10% paid and disclosed, 26% platform label only, 2% brand-owned. Posts shown as affiliate check out at 98 to 99% against the reviewer in hair care, sleep technology and premium fashion. **Still open:** what the 26% "platform label only" posts are. They are probably more shop posts without a tag, but the caption cannot say. And whether affiliate posts should count as earned is Tom's call; today they do not.

### Market filter, briefs, products and claimed benefits (18 November 2026)

- **Market filter.** Checked in the browser and on Postgres: the numbers change, the bar names the market, the choice survives a reload. Inside a small market the minimum samples hide what cannot be read.
- **Products and claimed benefits** (hair removal only). A model drafted each brand's product lines, then read 6,137 posts and 7,609 brand comments. A stronger model read a sample of 240 of each blind (`docs/accuracy-report-products.md`):
  - Post product line: where a line was named, the judge names the same one 94% of the time. Comments: 93%.
  - Claimed benefits: the judge confirms 88 to 90% for price, ease and safety. **Below the mark:** efficacy 72%, durability 75% (8 posts), service 63% (11 posts). Read the two claims tables as a direction, not to the point.
  - 43% of posts name no product line, so the product boxes cover the rest.
- **The arithmetic.** `npm run check:numbers` now recomputes 291 numbers, including the product and claims boxes. All match.

### Paid audience, creator score, monthly read and method page (19 November 2026)

- **Creator score** now counts cost and availability. Fees are the supplier's model, so cost carries 10% only.
- **Paid audience** is an average over the creators whose audience is known, 539 of 3,332 profiles in hair removal. It is hidden under five creators.
- **Monthly read** uses the dashboard's own eight-measures query, so the two cannot disagree. A month with under 30 of our posts says so.

### QA loop on the market filter, products and monthly read (19 November 2026)

Three rounds, each one review plus the checks, until a round found nothing.

- **Round 1.** Two reviewers read the three merges. The number check learned `--market` and now recalculates inside a market. The AI analyst was asked six questions and each answer was compared with the database. Found and fixed:
  - the analyst's period tool dropped the market, and it reported all-time numbers as "July";
  - the analyst showed posts with no product line as a line called "Unknown";
  - a failed monthly read was shown as "too few posts" and never retried;
  - a notification link dropped the saved market, and a market that fell off the list could not be cleared;
  - "Show all time instead" did nothing when only a market was set;
  - comments imported on their own got no market, so the market filter would drop them;
  - the paid audience counted a creator twice when they post for two brands;
  - a brief could quote praise for a rival as "in their words", and recommend "listing or sale advert" as the way to tell a story;
  - share of creators was a share of the sum of each brand's creators, not of all creators;
  - the number check passed with nothing compared when a box failed.
- **Round 2.** A third reviewer read only the fixes. Found and fixed: "all markets" chosen on purpose was lost on a reload or on the way back from Reports; a failed volume query read as a month with nothing in it; the checking script's own crash paths.
- **Round 3.** Nothing found. The number check passes in eight combinations of brand and market (142 to 336 numbers each), on Postgres and on the embedded database. The template check passes for all ten industries and every brand.
- **Hand read.** 37 posts: the 10 product lines I read were right; of 27 claim tags, one was doubtful and several could not be judged from the cut caption.

- **On live after the merge.** The number check passes for three combinations and the template check for two brands. The browser walk showed the period and market save taking about 11 seconds while the boxes load, so leaving sooner could lose it. The save now survives leaving the page.

`npm run check:numbers` now covers 336 numbers, including share of voice four ways and the minimum-sample rules.

### Fixes after the QA loop (19 November 2026)

- **Claim tags read a second time.** A stronger model read every caption again with stricter rules: a claim needs words that say it, liking is not a claim, gentle is safety and not efficacy. A blind judge on 300 posts now confirms 96 to 100% of the claims we tag (it was 63 to 90%). We tag fewer than the judge does: we find 78 to 90% of its price, efficacy, ease and safety claims and 55% of its durability and service claims. Reading the misses, the judge counts a bare shop hashtag or a tagged retailer as a claim and we do not.
  - **The finding changed.** Before, "service" looked praised more than claimed. That came from the weak tags. Now efficacy is the open benefit (29.5% of praise against 23.4% of claims), and safety and ease are claimed more than they are praised.
- **Creators on two platforms** are scored once per platform, not merged under one.
- **The written monthly review follows the market.** A review written with a market selected is about that market and kept apart from the all-markets one.
- **"What moved most"** ranks each measure on its own scale (5 points of a share, 0.2 of a ratio, a fifth of a rate), so a tiny share no longer outranks a real move.
- **An older fault found on the way:** on Postgres a written review did not come back in the month list after a reload. Fixed.
- **Import tested.** Two comments imported without their post got the post's market and showed under it, and not under another market.

### Small fixes sweep (19 November 2026)

- With a market selected, the dates, totals and month picker on the period bar are that market's.
- The market is named once on the period bar.
- A brief says its share figures are for the same period, and names an objection only when 5 or more brand comments raise it.
- The accuracy figures on the Method page come from `data/seed/accuracy.json`, which `check_accuracy.py` and `classify_products.py` write, with the day each was measured. The page's coverage counts are kept for ten minutes.
- The analyst's period tool keeps the market as it is at that moment, even if it was changed while the answer was being written.

### Closing the gaps to the brief (19 November 2026)

Built after a line-by-line rating of the product against Tom's brief (6.5 out of 10 for hair removal).

- **Per product:** amplify, answer and attack by product, the priority grid by product, and objections by product over time. Only five product lines have the 200 brand comments a comment measure needs.
- **Top 10 lists** per theme, per product and per rival.
- **Every answer is a brief:** the white space and the amplify, answer and attack list now get a creator and a paid audience too. Each theme brief adds keywords from the conversation and how to activate the creators in paid.
- **Per theme and per market:** the hook and format that win in each theme, the top themes of the five largest markets side by side, and where each theme grew first.
- **Switching** read from the comments by a model: the judge sees the same direction in 91% of the comments we count, and agrees on 95% of the ones we do not.
- **The loop:** a theme can be marked as acted on, and each month's read says whether our posts, our share and our engagement on it moved.
- **Audience match** is in the creator score, against a target audience set under Brands.
- A bug caught in testing: with no target set, audience match read 100% for creators with audience data. Fixed before merge.

### White space (19 November 2026)

The white-space list was empty because the brief's "no brand above 25%" cannot pass with six brands. Rebuilt per `docs/white-space-plan.md`.

- **Result on hair removal:** two open themes (shaving routine and how-to; method comparison) and two unclaimed (hauls, gift sets and empties; men's and unisex grooming).
- **Two changes made while testing, beyond the plan:**
  - A brand with more than half of a theme's posts owns it whatever its size. Without this, a brand that is most of one market read as owning nothing there.
  - A rewarded theme that is under a third unprompted is "brand-seeded", not white space. The hand read found "testing panels and gifted products" passing as open while 88% of it is gifted or paid.
- **Hand read:** 30 posts across the five themes first listed. All five are real conversations. One was removed by the rule above.
- **The arithmetic:** the number check grades every theme again from the raw files: 502 numbers, and 312 inside the United Kingdom.
- **Monthly report:** shows the open and unclaimed themes of the month, what is new, what closed and who took it, and which ones the team acted on.

### Second rating against the brief (19 November 2026)

Rated again line by line after the white-space build, with the live dashboard run box by box: 63 data boxes for hair removal, none empty and none under its minimum sample; 29 for an industry without comments.

- Hair removal: about 8 out of 10 (6.5 on the first rating). The other nine industries: about 5 (4 before).
- Sub-questions: 29 answered, 6 approximations, 4 not possible.
- Lowest parts: the Culture lens (not built), what the data lead is promised (coverage, an API, three readings under 90%), breadth beyond hair removal, and the length of the dashboard for a senior reader.
- The ratings are the builder's own. Nobody outside the build has rated it.

### One-page summary and the accuracy lift (23 November 2026)

**Summary view.** A dashboard now opens on one page: the eight measures and the box that answers each question, each with a button to the boxes behind it. "Everything" shows the full grid. It loads 7 queries where the full dashboard loads 63, in about two seconds on the test copy. It works on dashboards saved before it existed.

**Accuracy, hair removal.** Three readings were below the 90% mark. Each was read again by a stronger model.

- **Themes: 82% to 90%.** Judged on 300 posts by a blind reviewer (the first figure, 78%, was on 150 of them). The instructions were tuned on 150 posts and scored 94% on the other 150 and 85% on the tuned half in the final run. The second reading changed the theme of about one post in three.
- **The right attribute on a brand comment: 87% to 95%.** A third reading now has to name the same attribute, or the comment carries none. 975 of 3,586 attributes were dropped, so fewer comments carry an attribute (2,611) and the ones that do are more often right.
- **A comment is about the brand or not: 89% to 90 or 91%** (three runs: 91, 91, 90). A stronger model now reads every worded comment the first pass called "about the creator" or "other". It brought in 645 brand comments the first pass had missed. This one sits on the mark, not clear of it.
- **Buying signals: 100% of 150.** A third reading dropped 248 of 1,644. **A fault in the check was found on the way:** it had been sampling the supplier's old buying tag, not the corrected flag the dashboard uses. The earlier 91 to 92% figures measured the wrong thing. Fixed.

**What moved on the dashboard because of it.** Brand comments are 8,299 (7,654 before). Buying signals are 1,396. With better themes the white-space list is two themes, not four: "method comparison" fell under 30 posts and "men's and unisex grooming" is no longer above 1.2 times the norm.

**Checks.** The number check matches in four combinations of brand and market (485 numbers, 293 to 305 inside a market). The template check passes for three brands.

### Testing against the brief (23 November 2026)

A round built on the brief itself: does each answer follow the method the brief states, does it read sensibly, and does the AI analyst give the same answer.

- **The brief's rules, recalculated.** The number check now works out nine more of the brief's rules a second time from the raw files: missing from winning themes (share in the theme minus overall share), conversations that sell (engagement vs norm times purchase intent), spikes (a month at twice the three before, the post behind it and whether it was paid), objections that matter (frequency and likes), where rivals are weak (their objection rate minus ours), who drives buying, rising creators (views up and 1.5 times the norm), buying signals per brand, and content gap. 637 numbers in all, matching in six combinations of brand and market.
- **One difference from the brief's wording, fixed.** "Who drives buying" compared a creator with our own average. The brief says against the category. It now compares with the rate across all tracked brands.
- **The five answers read as a client.** Each carries what the brief names as its output. Nothing was changed.
- **The AI analyst, asked the brief's five questions word for word.** On the first run it disagreed with the dashboard on four of five: different winning themes, "no white space" where the dashboard shows two, the old creator score weights, and a different answer to "what should we fix". The cause: it worked each answer out again its own way. It now has a tool to read any element of the dashboard and is told to read the dashboard's answer first and give it as it stands. After the fix, all five answers match the dashboard item for item.

### Third rating against the brief, tested on live (23 November 2026)

Rated again line by line, with every test run on the live site.

- **Live tests, all passing:** every one of the 63 boxes returns data, none empty or under its minimum sample; the number check matches (637 of 637, and 398 of 398 for another brand inside one market); the dashboard builds for three brands; a browser walk of the summary, the full dashboard, the market filter, the Reports page and the Method page; and two of the brief's questions asked of the analyst, both answered with the dashboard's own answer.
- **Rating:** hair removal about 8.5 out of 10 (8 at the second rating, 6.5 at the first). The other nine industries about 5.5.
- **What moved it:** the one-page summary, the readings now at or past 90%, and the analyst giving the same answer as the page.
- **What still holds it back:** the Culture lens; samples, not full coverage; no API for a client's tools; only hair removal has comments and second readings; the summary took 18 seconds to load on live from cold; the thresholds and draft lists are not confirmed by Tom.
- The ratings are the builder's own.

### Closing the last gaps, stage 1 (24 November 2026)

From `docs/brief-match-plan.md`: the things the brief promises that the earlier reviews had not counted.

- **The three outcomes lead.** A box above the eight measures states salience, purchase intent (ours against all tracked brands) and better products, each with its direction.
- **A summary for each leader.** The summary can be read as the brand lead, the growth lead or the data lead: the boxes that answer what the brief says each asks first. Which boxes go under which question is my choice (`LEADER_VIEWS` in `src/lib/tom8.ts`).
- **The measures market by market**, in one table, with the norm taken across all markets so they compare like for like.
- **Top 10 creator lists ranked by the creator score**, per theme, per product and per rival, with the score's parts beside it. They were ranked by views or engagement.
- The number check covers the markets table: 673 numbers.

### Closing the last gaps, stage 2 (24 November 2026)

- **The worked example.** The brief's own next step: "run the full set end to end on one live dataset as the worked example". `/dashboard/<id>/example` is one document that follows the brief's headings in order, each with the boxes that carry its answer, for the dashboard's brands, period and market. It runs the dashboard's own queries, so it cannot disagree with it, and prints as a PDF. Which boxes go under which heading is set in `WORKED_EXAMPLE` in `src/lib/tom8.ts`.
- **Export** now works: the worked example, print or PDF of the current view, and every table as one spreadsheet file.
- **Share** copies a read-only link to the current view: same period, market and summary, with the chat and every editing control hidden. The proof of concept has no sign-in, so "read-only" hides the controls. It does not lock the dashboard.
- Checked in a browser on the test copy: the document for Venus in Germany has 8 chapters and 21 boxes with no errors; the spreadsheet has 37 tables; the shared link opens with nothing to edit.

### Closing the last gaps, stage 3 (24 November 2026)

- **The paid loop.** On the Reports page, a theme marked as acted on can now carry the creators briefed and whether paid ran. Each month's read then says what those creators posted about us on the theme (posts, engagement vs norm, buying signals under them) and how our paid posts on it did against the unpaid ones.
- **Half-answered questions closed.** New boxes: platforms each theme under-uses; audiences by age and gender (share of comments against share of creators); what people wish existed by product; variants people ask for. The creator score table shows months active and the positive share of comments. "Objections by product" says whether each line is getting worse (latest 90 days against the 90 before, 50+ comments each).
- **The audience's own words in each brief**, beside the hashtags: the comment keywords said at least one and a half times as often under the theme as elsewhere. The supplier's keywords are in the commenter's language and some are plain ("razor", "best"), so the line is short for some themes.
- Sub-questions now: 33 answered, 2 approximations, 4 not possible (`docs/brief-audit.md`).
- The number check covers the new boxes: 841 of 841 for Venus, 842 of 842 for Philips OneBlade, 495 of 495 for Estrid in Germany, on the test copy.
- The paid loop was checked through the page in a browser on the test copy: mark, add creators and paid, read the month.

### Closing the last gaps, stage 4 (24 November 2026)

- **Speed.** Each box's answer is now stored under its query, brands, period and market, and reused until the data changes (an import, a seed pack, corrected labels or rebuilt views all clear it). On the test copy the 65 boxes of a dashboard took 2.7 seconds the first time and 0.1 seconds the second, with the same answers. The first person to open a view after the data changes still waits for the queries.
- **A second theme read for hair care: tried, not shipped.** The stricter read that lifted hair removal was run over hair care's 3,000 posts. Against the 150 posts the judge had read, agreement went from 82% to 85%: 14 posts fixed, 9 broken. That is inside the noise for 150 posts and under the 90% mark, and it would have changed a third of the labels. The labels are left as they were. Lifting another industry needs what hair removal had: a second judged sample to tune the instructions on.
- The embedded database was run again: number check 841 of 841, stored answers and the paid loop both work on it.
- **On the live site** after the merge: number check 841 of 841 for Venus; the four new boxes return rows; the paid loop saves and reads back; a summary nobody had opened took 14.7 seconds the first time and 1.1 seconds the second. The live check was run for one brand and not walked in a browser.

### New imports, the last two approximations, and warm answers (25 November 2026)

- **New imports are read by the model.** Until now a later import fell back to the old word rules. The app now reads new posts and comments itself, with the same instructions the first data was read with, and applies the results like the first labels.
  - Tested with a real import on the test copy: 80 posts and 273 comments were read in about a minute and a half without anyone starting it, for about 43 cents at list prices, and showed on the dashboards.
  - Measured on rows whose labels are known (`npm run check:reader`, 300 posts and 600 comments): about the brand 94%, paid or gifted 95%, buying signal 95%, comment about the brand 96%, product line of a post 86%, attribute 83%, product line of a comment 80%, theme 86% (same theme, or one the other reading also lists).
  - Against the independent judge's 300 posts the new reader's themes are right 89% of the time. The first labels score 90%.
  - The first version gave attributes more freely than the first labels did, which would have made new months look different from old ones. It now takes a second look at every attribute, as the first labels had. After that the counts per attribute match in both directions.
  - **The hook is unreliable, and always was.** The same model with the same instructions gives the same hook only 63% of the time. That is a property of the hook label, not of new imports. The Method page now says to treat hook figures as rough.
- **The last two approximations are closed.** Product wishes are grouped by attribute, and price comments say how the price is judged and against what. Sub-questions: 35 answered, 4 not possible on this data. The judge agrees with the wish reading 91% of the time, the price view 86% and what the price is measured against 88%. The two price figures are under the 90% mark and are shown on the Method page as they are.
- **Warm answers.** After the data changes, the upkeep job works out the saved dashboards' boxes before anyone opens them. On the test copy a browser opening a warmed dashboard got 44 of 45 boxes from the store. It covers the 12 most recently changed saved dashboards with their saved period and market. A brand-new dashboard, or a period nobody saved, is still worked out on first view.
- The number check covers the new boxes: 946 of 946 for Venus, 947 of 947 for Philips OneBlade, 570 of 570 for Estrid in Germany. Template check passes for Venus (74 boxes) and the hair care brands. The embedded database passes the number check too.
- **On the live site** after the merge: the labels re-applied, the reader is switched on with nothing waiting, the number check matches 946 of 946 for Venus, the three new boxes return rows, and the upkeep job warmed 181 boxes across the 10 saved dashboards (a second run found all 181 stored). No import was sent to the live site, so the reader has not read anything there yet.
- The live site has no import token set, so the import and upkeep addresses are open to anyone who knows them. The preview address, which spends model tokens on request, refuses to run there until a token is set.
- One comment in the seed had never been read ("Igen"). It is now read (noise), so nothing waits on the live site at the start.

### Loading, saving, sharing and updating (26 November 2026)

- **The timeout on a new dashboard.** The owner saw "canceling statement due to statement timeout" on a brief. Alone that box takes 2.3 seconds on the live site. The page asked for all 81 boxes at once and they slowed each other past the 8 second limit. Boxes now load six at a time, the limit is 20 seconds, a box that runs out of time is tried once more by itself, and a failed box says so in plain words with a Try again button.
- **Loading is visible.** Each box shows a moving placeholder and says what it is doing: waiting its turn, working, still working, trying once more. The page shows how many boxes are ready.
- **Saving was broken, and is fixed.** A dashboard made from the default template could not be saved once its boxes were sent (moving a box, removing one): the save refused any box description longer than 240 characters, and the template's are longer. Changing the period still saved, which hid it. The limit is now 2,000 and the template check fails if any box could not be saved.
- **Share links that are a real lock.** A link has its own key, opens one dashboard for one period and market, and can read only that dashboard's boxes. Checked in a browser: the shared page called no other address, the dashboard's id was not in the page, a different query through the link was refused, and switching the link off stopped it at once.
- **Passcode.** With `SITE_PASSCODE` set, every page and address refused without it (pages, saving, deleting, data), share links kept working, and the right passcode opened the site. It is not set on the live site: that is the owner's step in Vercel.
- **Bring a dashboard up to date.** Checked on a dashboard with seven boxes removed, two changed and one of its own: the update offered exactly those, placed the seven where the template has them with nothing overlapping, kept the changed box's own period, left the owner's box alone, and a second check found nothing left to do.
- Number check 946 of 946, template check for Venus, hair care and one spirits brand, and the embedded database all pass.
- **On the live site**, in a real browser, after the merge: a new dashboard opened on a period nobody had viewed loaded all 81 boxes with none failing and never more than six requests at once. It took 61 seconds, with the count showing throughout; the summary is the default view and loads seven boxes. Saving the boxes worked. A share link opened using only its own address, refused a foreign query, and stopped when switched off. The two dashboards from 17 and 18 November are each offered 51 new boxes and 24 refreshed ones; 16 of their boxes are no longer in the template and stay as they are.

### Paid posts, loyalty and safety (26 November 2026)

Three kinds of information the supplier collects and the dashboard did not show.

- **The supplier's tags were not good enough to show as they are.** A brand's own reply was tagged as an "ad call-out", loyalty was tagged on first purchases, and safety complaints came in 389 spellings, some about a part breaking. Each tagged comment was read a second time and kept only when the reading agreed: 189 of 627 reactions to paid posts, 310 of 874 loyalty comments, 252 of 349 safety comments.
- **The judge on those readings:** paid posts 89%, loyalty 92%, safety 89%. On whether a comment counts at all: 92%, 93%, 93%. Two of the three are a point under the 90% mark and are shown on the Method page as they are.
- **Seven new boxes.** How the audience takes paid posts (per brand, by kind of post, by creator); loyalty per brand and per product, beside buying signals; a safety watch by product with the latest 90 days against the 90 before, and the kinds of harm against rivals.
- **What they say for Venus, all time:** 91 comments react to its posts being paid; 40% trust it, 29% distrust it. Loyalty is 41.6 per 1,000 brand comments against 55.2 for Estrid. Harm reports about Venus's intimate line: 8, against 51 for the rival's.
- **The import reader fills the same three for new comments.** Against the readings above it agrees 86%, 87% and 89% of the time and keeps about the same number of comments.
- **On the live site** after the merge: the labels re-applied and the number check matches 1,131 of 1,131 for Venus, which covers all seven new boxes. They were not walked in a browser there.
- Number check 1,131 of 1,131 for Venus, 1,132 of 1,132 for Philips OneBlade, 682 of 682 for Estrid in Germany. Template check for Venus, Veet and the hair care brands. Browser walk with no failed boxes.

### The supplier's full export (30 November 2026)

The owner sent the supplier's full database export for the nine industries other than hair removal: 87 brands, 523,169 posts and 2,510,908 comments, with full-length captions. The site held 71,378 of those posts (a sample of 1,000 a brand) and no comments for them.

- **Converter and loader.** All 71,378 posts already on the site are recognised (one platform's ids differ between exports, so they are matched by link), so nothing is duplicated and their labels stay. All nine industries convert in five minutes.
- **Spirits on the test copy:** loaded in 52 seconds. A dashboard goes from 34 boxes to 57, all five questions appear, and all boxes load in 6 seconds. With the supplier's tags alone, eight boxes that need the six attributes stay empty until the model reads the comments.
- **Size:** about 0.75 KB a comment and 2.2 KB a post in the database. All nine industries would need 3 to 3.5 GB.
- **Reading cost, measured:** $0.0017 a post and $0.0011 a comment as first built. Comments are now read in two steps, a cheap look first and the strict reading only where the comment is about the brand: $0.0004 a comment. Prices are the working estimates in `usage.ts`, not an invoice.
- **The two-step reader against the first labels** (hair removal, two samples of 600): about the brand or not 93%, attribute 88% and 95%, buying signal 93% and 96%, product line 86% and 89%. It finds about one brand comment in ten fewer than the first labels. Sending every doubtful comment to the strict reading was tried: it cost nearly as much as reading everything and found no more.
- The owner chose: spirits first, the cheaper reading, and loading through the import address.

### Each category in its own words: spirits (30 November 2026)

The owner opened a spirits dashboard and read "Efficacy: does it work". The six attributes are how a razor is judged, and they were written into the reader, so spirits comments were sorted into the wrong boxes as well as labelled with the wrong words. Plan: `docs/category-language-plan.md`. Built so far: the mechanism, and spirits end to end.

- **A profile per category** gives it its own dimensions, terms, buying signal and kinds of harm. The reader, the boxes and the Method page read it.
- **Spirits, drafted from its own comments:** taste and finish, price and value, finding the bottle, age, proof and batch, serve and mix, brand and credibility. Of 124 sampled comments that judge the drink on something specific, 1 fits none of the six. It is a draft: nobody who works in spirits has read it.
- **On the test copy:** the comments already read were read again in the new list. 406 found a dimension, against 198 under the old six. The spirits answer box now leads with taste and finish as what people praise and price as what they object to.
- **Hair removal is unchanged:** its profile is the original six, its reader keeps the original wording, and the number check matches 1,131 of 1,131 on both databases.
- Template check passes for Venus, a spirits brand and a sleep technology brand.

- **The other eight industries have drafted profiles too**, each from its own comments: a car is judged on range and charging, a destination on scenery and things to do, a team on its roster and coaching. How well sampled comments fit: 1 of 78 fit none for tourism, 7 of 175 for electric vehicles, 12 of 197 for fashion, 7 of 214 for the NFL teams, 5 of 105 for the country, 8 of 82 for enterprise technology. Two fit less well and need a second look: hair care (23 of 95 fit none) and sleep technology (21 of 95).
- **The words beyond the dimensions.** What is shown (titles, descriptions, column headers, written answers) is put in the category's terms: "tracked destinations", "booking intent", "our drinks". The template said "brand" 354 times across 71 boxes. Queries and data are untouched, and people's quoted words are left alone.
- **The judge on the spirits dimensions:** the same dimension or none on 254 of 300 comments (84%), under the 90% mark.

Not done yet from the plan: which boxes apply to which category beyond what the data already switches off; a wording check in the template check; a person reading each profile.

### Review of the category work, and its fixes (30 November 2026)

The owner asked for a review of the quality of the category changes. An independent reviewer read the code cold; the builder ran every box of a live spirits dashboard. The verdict: the direction was right, the quality was below the earlier work. What was found and what was done:

- **Claims were wiped.** The first upkeep run cleared the claimed benefits of every post the app had read, and nothing read them again. Now nothing is cleared before its replacement is in hand, claims are read again in the category's own list, and nothing is touched when the reader is off or a profile cannot be used. On the test copy 557 of 1,903 spirits posts have claims again.
- **The wording layer changed data.** It rewrote theme names in chart legends, creator handles and the audience's own keywords. It now applies only to the template's own text: titles, descriptions, the sentences a query composes, column headings and measure names. Data is shown as it is.
- **Boxes were found by title, and titles now differ by category.** The summaries, the worked example and the template update lost boxes or would have duplicated them. Every box now carries the name its template gave it (`tkey`) and is found by that.
- **The re-read was looser than the first read.** It kept a dimension on one reading where a new comment needs two that agree. It now needs two. Spirits on the test copy: 394 comments keep a dimension, against 406 on one look and 198 under the old six. So the earlier claim, that about twice as many comments find a home, stands on the strict rule.
- **The judge on the spirits dimensions, after that fix:** 242 of 300 (81%). It was 84% on the looser labels. Under the 90% mark either way.
- **One bad profile could break every industry.** Profiles are now validated; a file that cannot be used never becomes the default silently, its industry's labels and readings are left as they are, and the table of dimensions is never emptied while it is rewritten. A key that collides with a built-in answer ("design" in the electric vehicles profile) is refused; that one is renamed.
- **The upkeep job could stall** after the re-read was added. New rows are now read first, the re-read second, and the corrections once after both.
- **A load sent in pieces never announced new data.** The coverage from before its first piece is kept, and the last piece announces what the whole load added.
- **The converter could lose rows quietly.** A cut-off file or a row that is not JSON now stops it with an error. Brands are matched by exact name, or by name without a note in brackets, and the latter are listed. A rerun gave the same counts and byte-identical output for spirits.
- **A pack rebuild would have deleted imported data.** It now leaves an industry alone when it holds more than the pack, or has comments.
- **The analyst was still told the six attributes.** Its notes now point it at the dashboard's own list.
- **An empty "Loyalty by product" box** no longer appears where there are no product lines.
- **A notice on the dashboard** says when new comments of its industry are still being read and that comment figures are not final until then.
- **A check for every category** (`npm run check:category`): builds each industry's dashboard, runs every box, and fails on a failing box, an unfilled token, a word the category replaces, another category's dimension, or a row labelled with a dimension that is not the category's. All ten pass on the test copy. The hair removal number check cannot see a mistake in another category; this can.
- **The fixes were reviewed too, before merging, and that review found seven more bugs, all fixed:** an empty answer from the model was treated as an answer and cleared a batch (now it is a failed request, and a row is settled only by an answer that names it); one failing batch could block the rest (rows are tried three times, least-tried first, then given up on openly); a dashboard made before boxes had a stable name would have had boxes duplicated by an update (matched by title as a fallback); rewording the sentences in queries changed a comparison in an older template (only the default template's queries are reworded, and quoted column names are skipped); a load that never sent its last piece left its starting point behind for the next import (it now expires after six hours); the pack guard would have blocked a pack that merely shrank (it goes by a mark set when an export is loaded); the number check looked boxes up by title.
- Terms that collided with other words on the page went back to the plain one: "platform" (also the social platform), "country" (also the creator's country, now "nation"), and "hair product", which contained the word it replaced.

### Not verified
- The category check proves the wording and the labels are consistent, not that the figures are right. Only hair removal has a check that recalculates its numbers.
- For a team and a nation the comment sections still say "product": no plain word fits, and those sections do not show until their comments are loaded.
- All nine new profiles are a model's drafts. Nobody who knows the categories has read them. The one about a country is drawn from comments on a war and names its dimensions accordingly: it needs a careful human read before anyone relies on it.
- The wording layer swaps words by rule. Some sentences will read stiffly ("comments that signal supporting"). They were read for five categories, not all ten, and not box by box.
- Paid posts, loyalty and safety count only comments the supplier tagged. What it missed is not counted, so every figure is a floor. Nobody has measured how much it misses.
- The creator rows for paid posts rest on 3 to 7 comments each.
- Share links and the passcode were tested on the test copy. On the live site the passcode cannot be tested until it is set.
- A share link shows the dashboard as it is now, not as it was when the link was made. Only the period, market and view are fixed.
- The import reader was tested on hair removal only. The other nine industries have no product lines or comment labels to compare with.
- The import reader has not run on the live site. It needs the OpenAI key there, and the daily cron or an import through the API.
- Wishes by attribute rest on 35 comments.
- The analyst was tested on five questions on a test copy. Other phrasings, and questions the dashboard only half answers, were not tested.
- The new product-line and switching reads for the 645 added brand comments were not judged again; the earlier figures (93% and 91%) are assumed to hold.
- The white-space thresholds (1.5 times usual share, half the posts, 15% brand-led, a third unprompted) are mine. Tom has not confirmed them.
- The switching flows are small (391 comments in all). Most pairs rest on 3 to 20 comments.
- The product lines are a model's draft with one edit of mine (`docs/product-lines-draft.md`). Nobody who knows the brands has confirmed them.

- No person outside this build has checked a sample. The model checks and my own read are above; Tom or the team has not looked.
- The list of brand-owned accounts is a draft (`docs/brand-accounts-draft.md`). Earned share depends on it.
- Gifted posts are left out of earned share. Tom to confirm.
- The live site's own upgrade has not been watched.

## 2 December 2026: accuracy measured fairly, on the live site

The accuracy check had three faults of its own, found when sixteen labels came out below the line:

- It scored the attribute of every category against hair removal's six. It now uses the category's profile.
- It counted one text several times (a post about several brands is filed under each, its comments too), and it showed the judge less of a caption than the reader saw. Each text is now judged once, the judge sees the whole caption for shop links and the reader's 600 characters for "about the brand".
- It was run on a test copy where most spirits comments had never been read by the model.

Run against the live site on all ten industries (gpt-5.5 as judge, `docs/accuracy-report.md`): eight of the nine checks pass overall. Paid 97%, paid from the caption 91%, affiliate 99%, posts about the brand 92%, attribute 92%, buying signals 96%, unanswered questions 97%, earned creators 92%. Comments about the brand or category: 88%, below the line; the misses are mostly comments we leave out that the judge would count, so brand comments are undercounted, not padded.

Below the line in one place: posts about the brand for enterprise technology (73%) and the nation brand (83%), spirits comment labels at 87% to 89%, and earned creators for three spirits brands (hosted guests read as earned; the reader now counts a creator the brand hosted or invited as gifted, for new readings only).

Not done: the spirits posts already read were not read again for hosted creators (under 2% of earned posts). Enterprise technology's posts about the brand were not looked into.

A walk through a spirits dashboard (64 boxes run against the live data, none failing, none empty) changed five pieces of wording, and "What the copy should say" now leaves out comments that name a tracked rival and not us.
