import { getDb } from "./db";
import { ensureReady } from "./schema";
import { effectiveWindow, formatWindow, resolveWindow, type PeriodState } from "./period";
import { runForDashboard } from "./scope";
import { LEADER_VIEWS } from "./tom8";
import { leaderParts, ordered, summaryParts } from "./summary";
import { answerWidget, requestWindow } from "./widget-data";
import { boxKey, isDataWidget, type DashboardRecord, type WidgetSpec } from "./widgets";
import { DASHBOARD_TARGET, VERDICT_LABEL, hasContent, type BoxNote, type NoteInput } from "./notes-shared";

/**
 * Admin mode, the stored side: the notes of a dashboard and the Markdown file that hands them to
 * Claude. The file carries everything needed to find each box and change it: ids, the box's name
 * in its template, where it sits, its query and what it showed when the file was made.
 */
const DDL = `CREATE TABLE IF NOT EXISTS box_notes (
  dashboard_id text NOT NULL, target text NOT NULL, kind text NOT NULL, verdict text, body text NOT NULL DEFAULT '',
  route text, done boolean NOT NULL DEFAULT false, author text NOT NULL DEFAULT '', tkey text, title text,
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (dashboard_id, target)
)`;
const g = globalThis as unknown as { __siNotesReady?: Promise<void> };
async function ensure() {
  g.__siNotesReady ??= (async () => { await ensureReady(); await (await getDb()).exec(DDL); })().catch((e) => { g.__siNotesReady = undefined; throw e; });
  await g.__siNotesReady;
  return getDb();
}

function toNote(r: Record<string, unknown>): BoxNote {
  return {
    target: String(r.target), kind: r.kind as BoxNote["kind"], verdict: (r.verdict as BoxNote["verdict"]) ?? null, body: String(r.body ?? ""),
    route: (r.route as BoxNote["route"]) ?? null, done: !!r.done, author: String(r.author ?? ""), tkey: (r.tkey as string | null) ?? null,
    title: (r.title as string | null) ?? null, updated_at: new Date(r.updated_at as string).toISOString(),
  };
}

export async function listNotes(dashboardId: string): Promise<BoxNote[]> {
  const db = await ensure();
  return (await db.query(`SELECT * FROM box_notes WHERE dashboard_id = $1 ORDER BY updated_at`, [dashboardId])).map(toNote);
}

/** Saves the one note of a target, or removes it when it no longer says anything. */
export async function saveNote(dashboardId: string, n: NoteInput): Promise<BoxNote | null> {
  const db = await ensure();
  if (!hasContent(n)) {
    await db.query(`DELETE FROM box_notes WHERE dashboard_id = $1 AND target = $2`, [dashboardId, n.target]);
    return null;
  }
  const rows = await db.query(
    `INSERT INTO box_notes (dashboard_id, target, kind, verdict, body, route, done, author, tkey, title) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (dashboard_id, target) DO UPDATE SET kind = excluded.kind, verdict = excluded.verdict, body = excluded.body, route = excluded.route,
       done = excluded.done, author = excluded.author, tkey = excluded.tkey, title = excluded.title, updated_at = now() RETURNING *`,
    [dashboardId, n.target, n.kind, n.verdict, n.body, n.route, n.done, n.author, n.tkey ?? null, n.title ?? null],
  );
  return toNote(rows[0]);
}

export async function clearDoneNotes(dashboardId: string): Promise<void> {
  await (await ensure()).query(`DELETE FROM box_notes WHERE dashboard_id = $1 AND done`, [dashboardId]);
}
export async function deleteNotes(dashboardId: string): Promise<void> {
  await (await ensure()).query(`DELETE FROM box_notes WHERE dashboard_id = $1`, [dashboardId]);
}

/* ---------- The export ---------- */

const TEMPLATE_FILE: Record<string, string> = { tom8: "src/lib/tom8.ts", tom: "src/lib/tom.ts", tomnohash: "src/lib/tom.ts", starter: "src/lib/starter.ts", eran: "src/lib/templates.ts" };
const TYPE_NAME: Record<string, string> = { kpi: "headline number", line: "line chart", bar: "bar chart", stacked_bar: "stacked bar chart", segmented: "segmented bar", table: "table", text: "text box", section: "section header", insight: "answer box" };
const SHOWN_ROWS = 10;
/** Time the export may spend reading what the boxes show; past it the rest say they were not read. */
const SHOWN_BUDGET_MS = 150_000;

const quote = (s: string) => s.trim().split(/\r?\n/).map((l) => `> ${l}`).join("\n");
const oneLine = (v: unknown, max = 160) => {
  const s = (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)).replace(/\s+/g, " ").trim();
  return (s.length > max ? `${s.slice(0, max - 1)}…` : s).replace(/\|/g, "\\|");
};
/** The text of an answer box: list items as lines, tags dropped. */
function htmlToText(html: string): string {
  return html
    .replace(/<\s*li[^>]*>/gi, "\n- ").replace(/<\s*(br|\/p|\/div|\/ul|\/ol|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
}
function fence(text: string, lang = ""): string {
  const ticks = text.includes("```") ? "````" : "```";
  return `${ticks}${lang}\n${text.trim()}\n${ticks}`;
}

/** What a box showed for the window, as Markdown: the answer's text, or the first rows as a table. */
async function shown(w: WidgetSpec, dash: ReturnType<typeof resolveWindow>): Promise<string> {
  if (!w.sql || !isDataWidget(w.type)) return "";
  const win = effectiveWindow(dash, w.period);
  const res = await answerWidget(w.sql, requestWindow(win), undefined);
  const label = formatWindow(win);
  if (!res.ok) return `Shown at export (${label}): the box could not be read. Error: ${oneLine(res.error, 300)}`;
  const rows = res.body.rows;
  if (!rows.length) return `Shown at export (${label}): nothing. The query returned no rows.`;
  if (w.type === "insight") {
    const r = rows[0] as Record<string, unknown>;
    const text = [r.headline ? String(r.headline) : "", r.body ? htmlToText(String(r.body)) : ""].filter(Boolean).join("\n");
    return `Shown at export (${label}):\n\n${quote(text || oneLine(r, 600))}`;
  }
  const cols = Object.keys(rows[0]);
  const table = [`| ${cols.map((c) => oneLine(c)).join(" | ")} |`, `| ${cols.map(() => "---").join(" | ")} |`, ...rows.slice(0, SHOWN_ROWS).map((r) => `| ${cols.map((c) => oneLine((r as Record<string, unknown>)[c])).join(" | ")} |`)];
  const more = rows.length > SHOWN_ROWS ? `\n\nFirst ${SHOWN_ROWS} of ${rows.length}${res.body.truncated ? " or more" : ""} rows.` : "";
  return `Shown at export (${label}):\n\n${table.join("\n")}${more}`;
}

export interface ExportInput { dashboard: DashboardRecord; period: PeriodState; origin: string; by?: string }

/** The notes of a dashboard as one Markdown file for Claude. Done notes are left out. */
export async function exportNotes({ dashboard, period, origin, by }: ExportInput): Promise<string> {
  const db = await ensure();
  const notes = (await listNotes(dashboard.id)).filter((n) => !n.done && hasContent(n));
  const list = ordered(dashboard.widgets);
  const position = new Map(list.map((w, i) => [w.id, i + 1]));
  const sectionOf = new Map<string, WidgetSpec | null>();
  let section: WidgetSpec | null = null;
  for (const w of list) { if (w.type === "section") section = w; sectionOf.set(w.id, w.type === "section" ? null : section); }

  // The tabs of the summary and the boxes each one shows.
  const five = summaryParts(dashboard.widgets);
  const hasTabs = five.length >= 3 && dashboard.widgets.length > 20;
  const tabs = hasTabs
    ? [{ id: "five", label: "The five answers", boxes: five.flatMap((p) => p.boxes) }, ...LEADER_VIEWS.map((l) => ({ id: l.id, label: l.label, boxes: leaderParts(dashboard.widgets, l.asks).flatMap((p) => p.boxes) }))]
    : [];
  const tabsOf = (id: string) => tabs.filter((t) => t.boxes.some((b) => b.id === id)).map((t) => t.label);

  // A note finds its box by id, and by the box's template name when the id has changed since.
  const byId = new Map(dashboard.widgets.map((w) => [w.id, w]));
  const boxOf = (n: BoxNote) => byId.get(n.target) ?? (n.tkey ? dashboard.widgets.find((w) => w.tkey === n.tkey) : undefined);
  const boxNotes = notes.filter((n) => n.kind === "box").map((n) => ({ note: n, box: boxOf(n) }));
  const live = boxNotes.filter((x): x is { note: BoxNote; box: WidgetSpec } => !!x.box).sort((a, b) => position.get(a.box.id)! - position.get(b.box.id)!);
  const gone = boxNotes.filter((x) => !x.box);
  const keep = live.filter((x) => x.note.verdict === "keep" && !x.note.body.trim());
  const act = live.filter((x) => !keep.includes(x));
  const count = (v: string | null) => live.filter((x) => x.note.verdict === v).length;

  const templateFile = dashboard.template ? TEMPLATE_FILE[dashboard.template] ?? "src/lib/templates.ts" : "src/lib/templates.ts";
  const industry = dashboard.scope ? (await db.query<{ name: string }>(`SELECT name FROM industries WHERE id = $1`, [dashboard.scope.industry]))[0]?.name ?? dashboard.scope.industry : null;
  const win = resolveWindow(period);
  const repo = process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : null;
  const build = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null;
  const where = (w: WidgetSpec, n: BoxNote) => {
    if (!w.tkey) return "this dashboard only (the box was added by hand and is in no template)";
    if (n.verdict !== "edit" && n.verdict !== "remove") return `not asked (no Edit or Remove verdict). The box comes from the template, ${templateFile}`;
    if (n.route === "template") return `the template, ${templateFile}, so every dashboard gets it`;
    if (n.route === "dashboard") return "this dashboard only. Leave the template as it is";
    return "NOT CHOSEN. Ask the owner: the template or this dashboard only";
  };

  const out: string[] = [];
  out.push(`# Dashboard review: ${dashboard.name}`, "");
  out.push(
    "This file was exported from admin mode of the Social Influence app. A reviewer went through one dashboard and left notes on its boxes. Your job is to make the changes the notes ask for.",
    "",
    "How to work:",
    "",
    "1. **Plan first.** Read every note, then say in plain words what you will change for each box. Then stop and wait for the owner to say \"build it\". Change nothing before that.",
    "2. Each note says where its fix belongs.",
    `   - **The template:** change the box in the template file named in the note. Find it there by its template name, not by its title: titles are rewritten in each category's words. New dashboards get the fix, and existing ones are offered it by the "template has moved on" notice.`,
    `   - **This dashboard only:** change the stored dashboard and leave the template alone. Read it with \`GET ${origin}/api/dashboards/${dashboard.id}\`, change the box with the given id in its \`widgets\` list, and save with \`PUT\` to the same address and the body \`{"widgets": [...]}\`.`,
    "   - **Not chosen:** ask the owner before touching that box.",
    "3. Do not change the boxes listed under \"Do not change these\".",
    "4. \"Shown at export\" is what the reviewer saw. Numbers may have moved since, so run the query again before you rely on one.",
    "",
  );
  out.push("## The dashboard", "");
  out.push(`- Name: ${dashboard.name}`, `- Dashboard ID: \`${dashboard.id}\``, `- Address: ${origin}/dashboard/${dashboard.id}`);
  out.push(`- Template: ${dashboard.template ? `\`${dashboard.template}\` (${templateFile})` : "not recorded"}`);
  if (repo) out.push(`- Repository: ${repo}`);
  if (build) out.push(`- Site build when exported: \`${build}\``);
  if (dashboard.scope) out.push(`- Category: ${industry} (\`${dashboard.scope.industry}\`)`, `- Our brand: ${dashboard.scope.focal}`, `- Competitors: ${dashboard.scope.competitors.join(", ") || "none"}`);
  out.push(`- Period on screen: ${formatWindow(win)}`, `- Exported: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC${by ? ` by ${by}` : ""}`);
  out.push(`- Boxes on the dashboard: ${list.length}. Notes in this file: ${count("edit")} Edit, ${count("remove")} Remove, ${count("keep")} Keep, ${count(null)} with no verdict${gone.length ? `, ${gone.length} on boxes no longer there` : ""}.`, "");

  const whole = notes.find((n) => n.target === DASHBOARD_TARGET);
  if (whole) out.push("## Note on the whole dashboard", "", quote(whole.body), "", `By ${whole.author || "unnamed"}, ${whole.updated_at.slice(0, 10)}.`, "");

  const tabNotes = notes.filter((n) => n.kind === "tab");
  if (tabNotes.length) {
    out.push("## Notes on tabs", "", `The tabs are the summaries at the top of the dashboard. "The five answers" is built by \`summaryParts\` in src/lib/summary.ts. The others are \`LEADER_VIEWS\` in src/lib/tom8.ts, which lists the boxes of each by template name. A tab is code, so a change to one reaches every dashboard.`, "");
    for (const n of tabNotes) {
      const tab = tabs.find((t) => `tab:${t.id}` === n.target);
      out.push(`### Tab: ${tab?.label ?? n.title ?? n.target}`, "", quote(n.body), "");
      if (tab) out.push("Boxes it shows now, in order:", "", ...tab.boxes.map((b) => `- ${b.title} (\`${b.id}\`${b.tkey && b.tkey !== b.title ? `, template name "${b.tkey}"` : ""})`), "");
    }
  }

  if (keep.length) out.push("## Do not change these", "", "The reviewer marked these Keep.", "", ...keep.map((x) => `- ${position.get(x.box.id)}. ${x.box.title} (\`${x.box.id}\`)`), "");

  if (act.length) {
    out.push("## Boxes with notes", "");
    const started = Date.now();
    const blocks = await runForDashboard(dashboard, async () => {
      const res: string[][] = [];
      for (const { note, box } of act) {
        const b: string[] = [];
        const verdict = note.verdict ? VERDICT_LABEL[note.verdict].toUpperCase() : "NO VERDICT";
        b.push(`### ${position.get(box.id)}. ${box.title}`, "", `**Verdict: ${verdict}**`, "");
        b.push(note.body.trim() ? quote(note.body) : "> (no comment, the verdict is the instruction)", "");
        b.push(`- Fix it in: ${where(box, note)}`, `- Box ID: \`${box.id}\`${note.target !== box.id ? ` (the note was written when its id was \`${note.target}\`)` : ""}`);
        b.push(`- Template name: ${box.tkey ? `"${box.tkey}"` : "none, added by hand"}`, `- Type: ${TYPE_NAME[box.type] ?? box.type} (\`${box.type}\`)`);
        const sec = sectionOf.get(box.id);
        b.push(`- Section: ${box.type === "section" ? "this is a section header" : sec ? `${sec.title} (\`${sec.id}\`)` : "above the first section"}`);
        b.push(`- Place on the page: box ${position.get(box.id)} of ${list.length}, column ${box.layout.x + 1}, width ${box.layout.w} of 12, height ${box.layout.h}`);
        const on = tabsOf(box.id);
        b.push(`- Tabs that show it: ${on.length ? on.join(", ") : hasTabs ? "none, only the full dashboard" : "the dashboard has no tabs"}`);
        if (box.subtitle) b.push(`- Subtitle: ${oneLine(box.subtitle, 600)}`);
        if (box.unit) b.push(`- Unit: ${box.unit}`);
        const settings = (["x", "y", "series", "format", "colorBy", "horizontal", "normalize"] as const).filter((k) => box[k] !== undefined).map((k) => `${k}=${String(box[k])}`);
        if (settings.length) b.push(`- Chart settings: ${settings.join(", ")}`);
        if (box.period && box.period !== "inherit") b.push(`- Own period: ${typeof box.period === "string" ? box.period : JSON.stringify(box.period)}`);
        if (box.sample) b.push(`- Smallest sample: ${box.sample.min} ${box.sample.unit}`);
        b.push(`- Note by ${note.author || "unnamed"}, ${note.updated_at.slice(0, 10)}`, "");
        if (box.sql) {
          if (Date.now() - started > SHOWN_BUDGET_MS) b.push("Shown at export: not read, the export ran out of time. Run the query to see it.", "");
          else b.push(await shown(box, win).catch((e: Error) => `Shown at export: could not be read. Error: ${oneLine(e.message, 300)}`), "");
          b.push("Query:", "", fence(box.sql, "sql"), "");
        }
        if (box.content) b.push("Text of the box:", "", fence(box.content), "");
        res.push(b);
      }
      return res;
    });
    for (const b of blocks) out.push(...b);
  }

  if (gone.length) {
    out.push("## Notes on boxes no longer on the dashboard", "", "These boxes were removed or replaced after the note was written. Check whether the note still applies to the template.", "");
    for (const { note } of gone) out.push(`- **${note.title ?? note.target}** (was \`${note.target}\`${note.tkey ? `, template name "${note.tkey}"` : ""}). ${note.verdict ? `${VERDICT_LABEL[note.verdict]}. ` : ""}${oneLine(note.body, 1000)}`);
    out.push("");
  }

  out.push("## The whole page, in order", "", "Every box of the dashboard, so the order and the neighbours are clear. A mark in brackets is the reviewer's verdict.", "");
  const mark = new Map(live.map((x) => [x.box.id, x.note.verdict ? VERDICT_LABEL[x.note.verdict] : "note"]));
  for (const w of list) {
    const m = mark.get(w.id);
    out.push(w.type === "section" ? `- **${position.get(w.id)}. ${w.title}** (section, \`${w.id}\`)${m ? ` [${m}]` : ""}` : `  - ${position.get(w.id)}. ${w.title} (${TYPE_NAME[w.type] ?? w.type}, \`${w.id}\`${boxKey(w) !== w.title ? `, template name "${boxKey(w)}"` : ""})${m ? ` [${m}]` : ""}`);
  }
  out.push("");
  return out.join("\n");
}
