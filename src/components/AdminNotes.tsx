"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DASHBOARD_TARGET, VERDICTS, VERDICT_LABEL, asksRoute, hasContent, missingRoute, tabTarget, type BoxNote, type NoteInput } from "@/lib/notes-shared";
import type { WidgetSpec } from "@/lib/widgets";
import { useToast } from "./Toast";

/**
 * Admin mode on a dashboard: a reviewer leaves one note on any box, on a tab of the summary or on
 * the dashboard as a whole, and exports them as a Markdown file for Claude. Notes are stored on
 * the site, shared by everyone, and saved as they are typed. Outside the provider (a share link)
 * the mode is off and nothing of it renders.
 */
type SaveState = "saving" | "saved" | "error";
/** What a note is about, as the panel needs it. */
export interface NoteSubject { target: string; kind: NoteInput["kind"]; title: string; tkey?: string | null }
interface AdminValue {
  on: boolean;
  notes: Record<string, BoxNote>;
  open: NoteSubject | null;
  setOpen: (s: NoteSubject | null) => void;
  change: (s: NoteSubject, patch: Partial<Pick<NoteInput, "verdict" | "body" | "route" | "done">>) => void;
  status: Record<string, SaveState>;
  author: string;
  setAuthor: (name: string) => void;
  clearDone: () => Promise<void>;
}
const Ctx = createContext<AdminValue>({ on: false, notes: {}, open: null, setOpen: () => {}, change: () => {}, status: {}, author: "", setAuthor: () => {}, clearDone: async () => {} });
export const useAdmin = () => useContext(Ctx);

const NAME_KEY = "si_admin_name";
const read = (key: string) => { try { return window.localStorage.getItem(key) ?? ""; } catch { return ""; } };
const write = (key: string, v: string) => { try { window.localStorage.setItem(key, v); } catch { /* private mode */ } };

export function AdminProvider({ dashboardId, on, children }: { dashboardId: string; on: boolean; children: ReactNode }) {
  const toast = useToast();
  const [notes, setNotes] = useState<Record<string, BoxNote>>({});
  const [open, setOpen] = useState<NoteSubject | null>(null);
  const [status, setStatus] = useState<Record<string, SaveState>>({});
  const [author, setAuthorState] = useState("");
  const notesRef = useRef(notes);
  useEffect(() => { notesRef.current = notes; }, [notes]);
  const authorRef = useRef(author);
  useEffect(() => { authorRef.current = author; }, [author]);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (!on) { setOpen(null); return; }
    setAuthorState(read(NAME_KEY));
    let alive = true;
    fetch(`/api/dashboards/${dashboardId}/notes`).then((r) => r.json()).then((j: { notes?: BoxNote[] }) => {
      if (alive && j.notes) setNotes(Object.fromEntries(j.notes.map((n) => [n.target, n])));
    }).catch(() => { if (alive) toast("Could not load the notes"); });
    return () => { alive = false; };
  }, [on, dashboardId, toast]);

  const send = useCallback((target: string) => {
    const n = notesRef.current[target];
    if (!n) return;
    // keepalive: the last keystrokes still land if the reviewer leaves the page straight away.
    fetch(`/api/dashboards/${dashboardId}/notes`, { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(n) })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setStatus((s) => ({ ...s, [target]: "saved" }));
        // A note emptied of verdict and text is gone on the site: drop it here too, unless typing has resumed.
        const cur = notesRef.current[target];
        if (cur && !hasContent(cur) && !timers.current[target]) setNotes((all) => { const { [target]: _gone, ...rest } = all; void _gone; return rest; });
      })
      .catch(() => { setStatus((s) => ({ ...s, [target]: "error" })); toast("A note could not be saved. Check the connection and type again."); });
  }, [dashboardId, toast]);

  const change = useCallback<AdminValue["change"]>((s, patch) => {
    const prev = notesRef.current[s.target];
    const base: BoxNote = prev ?? { target: s.target, kind: s.kind, verdict: null, body: "", route: null, done: false, author: "", updated_at: new Date().toISOString() };
    const next: BoxNote = { ...base, ...patch, tkey: s.tkey ?? null, title: s.title.slice(0, 200), author: authorRef.current.trim(), updated_at: new Date().toISOString() };
    // The choice of where to fix belongs to an Edit or Remove on a template box: any other note carries none.
    if (!asksRoute(next)) next.route = null;
    notesRef.current = { ...notesRef.current, [s.target]: next };
    setNotes(notesRef.current);
    setStatus((st) => ({ ...st, [s.target]: "saving" }));
    clearTimeout(timers.current[s.target]);
    timers.current[s.target] = setTimeout(() => { delete timers.current[s.target]; send(s.target); }, patch.body === undefined ? 0 : 500);
  }, [send]);

  const setAuthor = useCallback((name: string) => { setAuthorState(name); write(NAME_KEY, name); }, []);
  const clearDone = useCallback(async () => {
    const r = await fetch(`/api/dashboards/${dashboardId}/notes`, { method: "DELETE" });
    const j = (await r.json().catch(() => ({}))) as { notes?: BoxNote[] };
    if (!r.ok || !j.notes) { toast("Could not clear the done notes"); return; }
    setNotes(Object.fromEntries(j.notes.map((n) => [n.target, n])));
    setOpen(null);
  }, [dashboardId, toast]);

  const value = useMemo<AdminValue>(() => ({ on, notes: on ? notes : {}, open: on ? open : null, setOpen, change, status, author, setAuthor, clearDone }), [on, notes, open, change, status, author, setAuthor, clearDone]);
  return <Ctx.Provider value={value}>{children}{on && open && <NotePanel />}</Ctx.Provider>;
}

/** The class that gives a box its coloured edge: its verdict, a plain note, a done note, and whether its note is open. */
export function useNoteClass(id: string): string {
  const { on, notes, open } = useAdmin();
  if (!on) return "";
  const n = notes[id];
  const c = !n || !hasContent(n) ? "" : n.done ? "has-note has-note--done" : `has-note has-note--${n.verdict ?? "plain"}`;
  return `${c}${open?.target === id ? " has-note--open" : ""}`;
}

/** The button on each box that opens its note. It shows the verdict, so the page can be scanned for what is left. */
export function NoteButton({ spec }: { spec: WidgetSpec }) {
  const { on, notes, open, setOpen } = useAdmin();
  if (!on) return null;
  const n = notes[spec.id];
  const filled = !!n && hasContent(n);
  const label = !filled ? "Add note" : n.done ? "Done" : n.verdict ? VERDICT_LABEL[n.verdict] : "Note";
  const isOpen = open?.target === spec.id;
  return (
    <button
      type="button"
      className={`notebtn no-drag ${filled ? `notebtn--${n.done ? "done" : n.verdict ?? "plain"}` : ""} ${isOpen ? "is-open" : ""}`}
      onClick={() => setOpen(isOpen ? null : { target: spec.id, kind: "box", title: spec.title, tkey: spec.tkey ?? null })}
      aria-label={`${filled ? "Open the note on" : "Add a note on"} ${spec.title}`}
      title={filled && n.body ? n.body : "Leave a note on this box"}
    >
      {label}{filled && n.body.trim() ? " ✎" : ""}{filled && missingRoute(n) ? <b aria-label="needs a choice of where to fix"> !</b> : null}
    </button>
  );
}

/** The note being written, docked at the bottom right so the box it is about stays in view. */
function NotePanel() {
  const { open, setOpen, notes, change, status } = useAdmin();
  const area = useRef<HTMLTextAreaElement>(null);
  const target = open?.target;
  useEffect(() => { area.current?.focus(); }, [target]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
  if (!open) return null;
  const n = notes[open.target];
  const draft = { kind: open.kind, verdict: n?.verdict ?? null, tkey: open.tkey ?? null, route: n?.route ?? null, done: n?.done ?? false };
  const st = status[open.target];
  const about = open.kind === "box" ? "Note on this box" : open.kind === "tab" ? "Note on this tab" : "Note on the whole dashboard";
  return (
    <aside className="notepanel no-print" role="dialog" aria-label={`${about}: ${open.title}`}>
      <div className="notepanel__head">
        <div><span className="im-text-description">{about}</span><b>{open.title}</b></div>
        <button className="im-btn im-btn-ghost im-btn-sm" onClick={() => setOpen(null)}>Close</button>
      </div>
      {open.kind === "box" && (
        <div className="notepanel__verdicts" role="group" aria-label="Verdict">
          {VERDICTS.map((v) => (
            <button key={v} type="button" aria-pressed={draft.verdict === v} className={`verdict verdict--${v} ${draft.verdict === v ? "is-on" : ""}`} onClick={() => change(open, { verdict: draft.verdict === v ? null : v })}>{VERDICT_LABEL[v]}</button>
          ))}
        </div>
      )}
      <textarea
        ref={area}
        className="im-input notepanel__text"
        rows={5}
        maxLength={4000}
        aria-label="Note"
        placeholder={open.kind === "box" ? "What is wrong, or what should change? Say it the way you would tell a person." : open.kind === "tab" ? "For example: this tab should open on a different box." : "Anything no single box covers: a missing box, the order of sections."}
        value={n?.body ?? ""}
        onChange={(e) => change(open, { body: e.target.value })}
      />
      {asksRoute(draft) && (
        <fieldset className={`notepanel__route ${draft.route ? "" : "is-missing"}`}>
          <legend>Where should this be fixed?</legend>
          <label><input type="radio" name="note-route" checked={draft.route === "template"} onChange={() => change(open, { route: "template" })} /> The template, so every dashboard gets it</label>
          <label><input type="radio" name="note-route" checked={draft.route === "dashboard"} onChange={() => change(open, { route: "dashboard" })} /> This dashboard only</label>
          {!draft.route && <span className="notepanel__warn">Pick one to complete this note.</span>}
        </fieldset>
      )}
      {open.kind === "box" && !open.tkey && (draft.verdict === "edit" || draft.verdict === "remove") && <p className="im-text-description">This box was added by hand, so the fix is for this dashboard only.</p>}
      <div className="notepanel__foot">
        <label className="notepanel__done"><input type="checkbox" checked={draft.done} disabled={!n || !hasContent(n)} onChange={(e) => change(open, { done: e.target.checked })} /> Done</label>
        <span className="im-text-description" role="status">{st === "saving" ? "Saving…" : st === "error" ? "Not saved" : st === "saved" ? "Saved" : n ? `Last edited${n.author ? ` by ${n.author}` : ""}` : "Saves as you type"}</span>
        <span className="grow" />
        {n && hasContent(n) && <button className="im-btn im-btn-ghost im-btn-sm" onClick={() => { change(open, { verdict: null, body: "", route: null, done: false }); setOpen(null); }}>Delete note</button>}
      </div>
    </aside>
  );
}

/** The bar at the top of the dashboard in admin mode: progress, the reviewer's name, the wider notes and the export. */
export function AdminBar({ dashboardId, widgets, tab, exportQuery, dirty }: {
  dashboardId: string;
  widgets: WidgetSpec[];
  /** The tab of the summary on screen, or null on the full dashboard. */
  tab: { id: string | null; label: string } | null;
  /** The period and market on screen, as a query string without the question mark. */
  exportQuery: string;
  dirty: boolean;
}) {
  const { notes, setOpen, author, setAuthor, clearDone } = useAdmin();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const ids = useMemo(() => new Set(widgets.map((w) => w.id)), [widgets]);
  const all = Object.values(notes).filter(hasContent);
  const onBoxes = all.filter((n) => n.kind === "box" && ids.has(n.target));
  const open = all.filter((n) => !n.done);
  const done = all.length - open.length;
  const needRoute = onBoxes.filter(missingRoute).length;
  const wholeNote = notes[DASHBOARD_TARGET];
  const tabNote = tab ? notes[tabTarget(tab.id)] : undefined;
  const href = () => {
    const q = new URLSearchParams(exportQuery);
    if (author.trim()) q.set("by", author.trim());
    return `/api/dashboards/${dashboardId}/notes/export?${q.toString()}`;
  };
  const warn = () => { if (dirty) toast("The dashboard has unsaved changes. The export describes the saved dashboard."); };
  const copy = async () => {
    setBusy(true);
    warn();
    try {
      const r = await fetch(href());
      if (!r.ok) throw new Error();
      await navigator.clipboard.writeText(await r.text());
      toast(`Copied ${open.length} ${open.length === 1 ? "note" : "notes"} for Claude`);
    } catch {
      toast("Could not copy. Use Export comments to download the file instead.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="adminbar no-print" role="region" aria-label="Admin mode">
      <b className="adminbar__title">Admin mode</b>
      <span className="adminbar__count">{onBoxes.length} of {widgets.length} boxes commented{done ? `, ${done} done` : ""}</span>
      {needRoute > 0 && <span className="im-badge im-badge-warning" title="An Edit or Remove on a template box must say where the fix lands">{needRoute} {needRoute === 1 ? "note needs" : "notes need"} a choice of where to fix</span>}
      <span className="grow" />
      <input className="im-input adminbar__name" aria-label="Your name" placeholder="Your name" value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} title="Stored with each note you write" />
      <button className={`im-btn im-btn-secondary im-btn-sm ${wholeNote && hasContent(wholeNote) ? "adminbar__has" : ""}`} onClick={() => setOpen({ target: DASHBOARD_TARGET, kind: "dashboard", title: "The whole dashboard" })}>Note on the whole dashboard</button>
      {tab && <button className={`im-btn im-btn-secondary im-btn-sm ${tabNote && hasContent(tabNote) ? "adminbar__has" : ""}`} onClick={() => setOpen({ target: tabTarget(tab.id), kind: "tab", title: tab.label })}>Note on this tab</button>}
      {done > 0 && <button className="im-btn im-btn-ghost im-btn-sm" onClick={() => void clearDone()}>Clear done notes</button>}
      <button className="im-btn im-btn-secondary im-btn-sm" disabled={busy || open.length === 0} onClick={() => void copy()}>{busy ? "Copying…" : "Copy comments"}</button>
      <a className={`im-btn im-btn-primary im-btn-sm ${open.length === 0 ? "is-disabled" : ""}`} aria-disabled={open.length === 0} href={open.length === 0 ? undefined : `${href()}&download=1`} onClick={warn} title="A Markdown file with every open note and all the details Claude needs">Export comments ({open.length})</a>
    </div>
  );
}
