# Admin mode: comment on boxes, export for Claude

Status: built on 7 December 2026, see "As built" at the end. The owner answered twelve questions on 7 December 2026; the answers are folded in below and listed at the end.

## What it is for

A new dashboard has good boxes and bad ones. An admin walks through it, leaves a note on any box, and exports the notes as one Markdown file. That file goes into Claude, and it holds everything Claude needs to find each box and change it without asking questions.

## What the admin sees

1. **A switch in the dashboard header: "Admin mode".** Off by default. The choice is remembered in that browser. It never appears on share links.
2. **With it on, every box gets a comment strip under its title.** This covers charts, tables, answer boxes, text boxes and section headers. The strip has:
   - a verdict: Keep, Edit, Remove, or none
   - a free text note ("the list recommends tiny creators, add a reach floor")
   - for an Edit or Remove on a template box, a required choice: fix the template, or this dashboard only. The note does not count as complete until one is picked. Keep notes and boxes added by hand do not ask.
   - saved as you type, with a small "Saved" mark
3. **Boxes with a note show a coloured edge**, green for Keep, amber for Edit, red for Remove. So you can scroll and see what is left to review.
4. **A bar at the top in admin mode** shows "7 of 61 boxes commented" and has three buttons:
   - "Note on the whole dashboard", for things no box covers ("there is no box on price", "section 3 should come before section 2")
   - "Export comments", which downloads the Markdown file
   - "Copy", which puts the same text on the clipboard
5. **You do not have to comment on every box.** Export works at any point and only includes the boxes you commented on.
6. **After Claude has made the changes**, the admin ticks a note as done, or uses "Clear done notes". Done notes are left out of the next export.

A box that shows on several tabs (The five answers, Brand lead, and so on) is one box with one note, shared by all admins and edited in place. Its note shows wherever the box shows. Each tab also takes its own note, for things like "Brand lead should open on a different box". Section headers take notes like any box, so "add a box on price here" goes on the section it belongs in.

Admin mode works on the main dashboard page only. The monthly report, the worked example and the creator pages are left for later.

## What the export file contains

One file, named like `venus-hair-removal-comments-2026-12-07.md`.

**At the top, once:**
- a short instruction to Claude: what this file is, the repository, and to plan first. Claude says in plain words what it will change for each box and waits for "build it" before changing anything.
- dashboard name, dashboard ID, and its address on the site
- which template it was made from and that template's version
- the category, our brand and the competitors
- the time period shown when the export was made
- the note on the whole dashboard, if any
- counts: how many Keep, Edit, Remove

**Then a short list, "Do not change these":** one line for each box marked Keep.

**Then the tab notes**, each with the tab's name and the boxes it shows.

**Then one block per box marked Edit or Remove, or with a note and no verdict:**
- verdict and the admin's note, word for word
- the box title as shown, and its name in the template (the name code looks boxes up by, which stays the same across categories)
- the box ID inside this dashboard
- the box type (chart, table, answer box, text, section header)
- where it sits: the section header above it, its position number on the page, and which tabs show it
- subtitle and unit as shown
- the full query behind it, or its text if it has no query
- what it showed at export time: the headline and text for an answer box, or the first 10 rows for a chart or table. This matters. A note like "this number looks wrong" is useless without the number.
- where to change it: "template box, in `src/lib/tom8.ts`" or "added by hand, only in this dashboard"

**At the end:** a one-line list of every box that was not commented on (title and ID), so Claude can see the whole page order and does not break a neighbour.

Sample of one block:

```
## 14. The answer: creators to brief first
Verdict: EDIT
Comment: Recommends creators with 5,000 followers. Add a reach floor and say which score parts are missing.

- Dashboard: Venus, hair removal (id d_8f2k1x)
- Box id: w_31
- Template name: The answer: creators to brief first
- Type: answer box
- Section: 4. Which creators win in each conversation?
- Tabs: The five answers, Growth lead
- Change it in: src/lib/tom8.ts (template box)

Shown at export (1 Sep to 30 Nov 2026):
> Brief abbyb12xx first. ...

Query:
(full SQL here)
```

## How Claude applies it

The file tells Claude which of two routes to take for each box:

- **Template box:** change the template in `src/lib/tom8.ts`. Every new dashboard gets the fix. Existing dashboards get the "template has moved on" notice and pick it up with one click. This is the right route for most notes, because a bad box in one dashboard is bad in all of them.
- **Box added by hand, or a note marked "this dashboard only":** change that one dashboard through the site's own dashboard address, using the dashboard ID and box ID.

The admin picks the route on every Edit or Remove note for a template box. There is no default.

## How it is stored

- Notes are saved on the site's database in a new table, one row per box per dashboard, plus one row for the whole-dashboard note. Fields: dashboard ID, box ID, template name of the box, verdict, note, who wrote it, done or not, when.
- Saved on the site, not in the browser. So a note survives a different laptop, and two admins see each other's notes.
- If a box is deleted while it has a note, the note is kept and shown in the export under "box no longer on the dashboard".
- Deleting a dashboard deletes its notes.

## Who counts as an admin

The site has no sign-in. So in the first version, anyone who can open the site can turn admin mode on. Once you set the site passcode in Vercel, that means anyone with the passcode. The admin types their name once and it is stored with each note.

## Build steps

1. Table and two addresses: read all notes for a dashboard, save one note. Behind the site passcode like the rest.
2. The switch in the header and the top bar with the count.
3. The comment strip on every box type, with the coloured edge.
4. The whole-dashboard note.
5. The export: build the Markdown on the server, including what each box showed for the period on screen. Download and Copy buttons.
6. Done tick and "Clear done notes".
7. Tests: save and reload a note; a note on a box shown on two tabs; export with zero, one and many notes; a note on a deleted box; share links show no trace of admin mode. Then one real run: comment on three boxes locally, export, and check that a fresh Claude session can act on the file alone.
8. A paragraph in `docs/HANDOVER.md`.

## Left out of the first version

- Replies and threads on a note. One note per box, edited in place.
- Applying the notes from inside the site. The export goes to Claude by hand, as you described.
- Screenshots in the export. The shown numbers are included as text instead.
- Real admin accounts.

## The owner's answers, 7 December 2026

1. What a fix changes: asked on every note. No default.
2. Verdicts: Keep, Edit, Remove, plus the free text note.
3. Who can use admin mode: anyone who can open the site. Each person types their name once.
4. Shown data in the export: the first 10 rows, or the headline and text of an answer box.
5. Notes per box: one shared note, edited in place. The last editor's name is stored.
6. Things that are missing: one note for the whole dashboard, and section headers take notes.
7. After the fix: the admin ticks notes done. Done notes drop out of the next export and can be cleared.
8. Getting the export out: Download and Copy.
9. Tabs: a box has one note across all tabs, and each tab takes its own note.
10. Where it works: the main dashboard page only.
11. Keep boxes: exported as a short "Do not change these" list.
12. Instruction to Claude: plan first, then wait for "build it".

## As built

Built as planned, with these differences:

- **The note opens from a button on each box, not a strip under the title.** Small boxes, such as a headline number two rows high, have no room for a strip. The button shows the verdict, and the note itself opens in a panel docked at the bottom right, so the box stays in view.
- **There is no template version number.** The export gives the template's name and file, and the site build it was exported from.
- **A Keep with a comment is exported in full**, since the comment may ask for something. A Keep without one goes in the "Do not change these" list.
- **A note finds its box by id, then by its template name.** So a note survives a box being replaced by the "template has moved on" update.
- **The last section of the export lists every box in page order**, with the verdict next to the commented ones, not only the uncommented boxes.
- **Reading what the boxes showed has a time limit** of two and a half minutes per export. Past it, a box says it was not read.

Code: `src/lib/notes.ts` (storage and export), `src/lib/notes-shared.ts` (the note's shape), `src/components/AdminNotes.tsx` (switch state, bar, button, panel), `src/app/api/dashboards/[id]/notes` (read, save, clear, export). The tab summaries moved from `DashboardCanvas.tsx` to `src/lib/summary.ts` so the export can use them.

Tested in a browser on a local copy with a hair removal dashboard: off by default; Edit asks where to fix and flags a note without a choice; one note across two tabs; tab and dashboard notes; notes survive a reload; download and copy give the same file; a done note leaves the export; clearing done notes; a note on a deleted box; nothing shows on a read-only view or a share link. Not tested: a fresh Claude session acting on an exported file.
