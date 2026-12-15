"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { effectiveWindow, addDays, ISO_DATE, type WidgetPeriod } from "@/lib/period";
import { usePeriod } from "./PeriodContext";
import type { Row } from "@/lib/chart-data";
import { WIDGET_TYPES, isDataWidget, type WidgetSpec } from "@/lib/widgets";
import { Markdown, WidgetBody } from "./WidgetBody";
import { announceUsage, OUT_OF_TOKENS_MESSAGE, type UsageLine } from "@/lib/usage-shared";
import { OutOfTokensCard, UsageNote } from "./Tokens";

async function runSql(sql: string, win?: { start?: string; end?: string }): Promise<{ rows: Row[]; error?: string }> {
  const r = await fetch("/api/widgets/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql, window: win }) });
  const j = (await r.json()) as { rows?: Row[]; error?: string };
  if (!r.ok) return { rows: [], error: j.error ?? "Query failed" };
  return { rows: j.rows ?? [] };
}

/** One message of the conversation about a query. */
interface AssistMessage { role: "user" | "assistant"; text: string; usage?: UsageLine; error?: boolean; outOfTokens?: boolean; change?: { before: string; after: string; note: string; undone?: boolean } }

export function WidgetEditor({ initial, dashboardId, onSave, onClose }: { initial: WidgetSpec; dashboardId?: string; onSave: (w: WidgetSpec) => void; onClose: () => void }) {
  const [spec, setSpec] = useState<WidgetSpec>(initial);
  const period = usePeriod();
  const winStart = effectiveWindow(period.window, spec.period).start;
  const winEnd = effectiveWindow(period.window, spec.period).end;
  const win = useMemo(() => ({ start: winStart, end: winEnd }), [winStart, winEnd]);
  const [result, setResult] = useState<{ rows: Row[]; error?: string }>({ rows: [] });
  const [running, setRunning] = useState(false);
  // The conversation about this query. An answer that changed the query keeps the query it replaced, so it can be undone.
  const [assistRequest, setAssistRequest] = useState("");
  const [assistBusy, setAssistBusy] = useState<"explain" | "chat" | null>(null);
  const [thread, setThread] = useState<AssistMessage[]>([]);
  const threadEnd = useRef<HTMLDivElement>(null);
  useEffect(() => { threadEnd.current?.scrollIntoView({ block: "nearest" }); }, [thread, assistBusy]);

  const assist = async (mode: "explain" | "chat") => {
    const request = mode === "explain" ? "Explain this query" : assistRequest.trim();
    if (!spec.sql || assistBusy || !request) return;
    const sqlBefore = spec.sql;
    const history = thread.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text }));
    setAssistBusy(mode);
    setThread((t) => [...t, { role: "user", text: request }]);
    if (mode === "chat") setAssistRequest("");
    try {
      const r = await fetch("/api/sql-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, sql: sqlBefore, request, history, dashboardId, widget: { title: spec.title, type: spec.type, x: spec.x, y: spec.y, series: spec.series } }),
      });
      const j = (await r.json()) as { error?: string; usage?: UsageLine; explanation?: string; reply?: string; sql?: string; columns?: string[]; rowCount?: number; warning?: string };
      if (!r.ok) throw new Error(j.error ?? "The assistant failed");
      if (j.usage) announceUsage(j.usage.balance);
      if (mode === "explain" || !j.sql) {
        setThread((t) => [...t, { role: "assistant", text: (mode === "explain" ? j.explanation : j.reply) ?? "", usage: j.usage }]);
      } else {
        const next = j.sql;
        set("sql", next);
        setThread((t) => [...t, { role: "assistant", text: j.reply ?? "Query updated.", usage: j.usage, change: { before: sqlBefore, after: next, note: `${j.rowCount ?? 0} rows · columns: ${(j.columns ?? []).join(", ")}${j.warning ? `. ${j.warning}` : ""}` } }]);
        setResult(await runSql(next, win));
      }
    } catch (e) {
      const message = (e as Error).message;
      setThread((t) => [...t, { role: "assistant", text: message, error: true, outOfTokens: message === OUT_OF_TOKENS_MESSAGE }]);
    } finally {
      setAssistBusy(null);
    }
  };
  /** Puts back the query an answer replaced. */
  const undoChange = (index: number) => {
    const before = thread[index]?.change?.before;
    if (before === undefined) return;
    set("sql", before);
    setThread((t) => t.map((m, i) => (i === index && m.change ? { ...m, change: { ...m.change, undone: true } } : m)));
    void runSql(before, win).then(setResult);
  };
  const set = <K extends keyof WidgetSpec>(k: K, v: WidgetSpec[K]) => setSpec((s) => ({ ...s, [k]: v === "" ? undefined : v }));
  const rows = result.rows;
  const err = result.error;

  const run = async () => {
    if (!spec.sql) return;
    setRunning(true);
    const res = await runSql(spec.sql, win);
    setResult(res);
    setRunning(false);
  };
  useEffect(() => {
    if (!initial.sql) return;
    let alive = true;
    runSql(initial.sql, win).then((res) => alive && setResult(res));
    return () => {
      alive = false;
    };
  }, [initial.sql, win]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const dataType = isDataWidget(spec.type);
  const columns = rows[0] ? Object.keys(rows[0]) : [];

  return (
    <div className="modal-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal--wide" role="dialog" aria-label="Edit widget">
        <div className="modal__head">
          <h3 className="im-text-header">Edit element</h3>
          <button className="im-btn im-btn-ghost im-btn-sm" onClick={onClose}>Close</button>
        </div>
        <div className="modal__body">
          <div className="editor-grid">
            <label><span className="im-label">Title</span><input className="im-input" value={spec.title} onChange={(e) => setSpec((s) => ({ ...s, title: e.target.value }))} /></label>
            <label><span className="im-label">Subtitle</span><input className="im-input" value={spec.subtitle ?? ""} onChange={(e) => set("subtitle", e.target.value)} /></label>
            <label><span className="im-label">Type</span>
              <select className="im-select" value={spec.type} onChange={(e) => set("type", e.target.value as WidgetSpec["type"])}>
                {WIDGET_TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
              </select>
            </label>
          </div>
          {dataType && <PeriodField value={spec.period} onChange={(v) => setSpec((s) => ({ ...s, period: v }))} />}
          {dataType && (
            <>
              <div className="editor-grid">
                <label><span className="im-label">Category / x column</span>
                  <select className="im-select" value={spec.x ?? ""} onChange={(e) => set("x", e.target.value)}>
                    <option value="">auto</option>{columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label><span className="im-label">Value / y column</span>
                  <select className="im-select" value={spec.y ?? ""} onChange={(e) => set("y", e.target.value)}>
                    <option value="">auto</option>{columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label><span className="im-label">Series column</span>
                  <select className="im-select" value={spec.series ?? ""} onChange={(e) => set("series", e.target.value)}>
                    <option value="">none (columns are series)</option>{columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label><span className="im-label">Colour by</span>
                  <select className="im-select" value={spec.colorBy ?? "auto"} onChange={(e) => set("colorBy", e.target.value as WidgetSpec["colorBy"])}>
                    {["auto", "brand", "platform", "sentiment", "tier"].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label><span className="im-label">Number format</span>
                  <select className="im-select" value={spec.format ?? ""} onChange={(e) => set("format", e.target.value as WidgetSpec["format"])}>
                    <option value="">auto</option>{["number", "compact", "percent", "currency", "decimal", "ratio", "points"].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <div className="row" style={{ alignItems: "flex-end", gap: "1rem", paddingBottom: "0.4rem" }}>
                  <label className="row"><input type="checkbox" checked={!!spec.horizontal} onChange={(e) => set("horizontal", e.target.checked)} /> Horizontal</label>
                  <label className="row"><input type="checkbox" checked={!!spec.normalize} onChange={(e) => set("normalize", e.target.checked)} /> Show as 100% share</label>
                </div>
              </div>
              <label>
                <span className="im-label">SQL (read-only, Postgres)</span>
                <textarea className="im-textarea code" rows={7} value={spec.sql ?? ""} onChange={(e) => set("sql", e.target.value)} spellCheck={false} />
              </label>
              <div className="row">
                <button className="im-btn im-btn-secondary im-btn-sm" onClick={() => void run()} disabled={running}>{running ? "Running…" : "Run query"}</button>
                <button className="im-btn im-btn-light im-btn-sm" onClick={() => void assist("explain")} disabled={!!assistBusy || !spec.sql} title="A plain-language explanation of what this query reads and returns">
                  {assistBusy === "explain" ? "Explaining…" : "✦ Explain with AI"}
                </button>
                <span className="im-text-description">{rows.length ? `${rows.length} rows · columns: ${columns.join(", ")}` : ""}</span>
                {err && <span className="im-badge im-badge-error">{err}</span>}
              </div>
              <div className="assist">
                <div className="assist__head">
                  <span className="sidebar__mark" style={{ width: 22, height: 22, fontSize: 10, borderRadius: 6 }}>AI</span>
                  <b>Chat about this query</b>
                  <span className="im-text-description">Ask what it does, or say what to change. A change lands in the SQL box above and in the preview below.</span>
                </div>
                {(thread.length > 0 || assistBusy) && (
                  <div className="assist__thread" role="log" aria-label="Conversation about this query">
                    {thread.map((m, i) => (
                      <div key={i} className={`assist__msg assist__msg--${m.role} ${m.error && !m.outOfTokens ? "assist__msg--error" : ""}`}>
                        {m.outOfTokens ? <OutOfTokensCard message={m.text} /> : m.role === "assistant" && !m.error ? <Markdown text={m.text} /> : <p>{m.text}</p>}
                        {m.change && (
                          <div className="assist__change">
                            <span className={`im-badge ${m.change.undone ? "" : "im-badge-success"}`}>{m.change.undone ? "Change undone" : "Query updated"}</span>
                            <span className="im-text-description">{m.change.note}</span>
                            {!m.change.undone && <button className="im-btn im-btn-ghost im-btn-sm" onClick={() => undoChange(i)} disabled={!!assistBusy}>Undo this change</button>}
                          </div>
                        )}
                        {m.usage && <UsageNote usage={m.usage} />}
                      </div>
                    ))}
                    {assistBusy && <div className="assist__msg assist__msg--assistant assist__msg--wait">{assistBusy === "explain" ? "Reading the query…" : "Thinking…"}</div>}
                    <div ref={threadEnd} />
                  </div>
                )}
                <div className="chat__input">
                  <input
                    className="im-input"
                    aria-label="Message to the query assistant"
                    placeholder={thread.length ? "Reply, ask another question or describe another change…" : "For example: only TikTok, split by platform, why does it need 200 comments?"}
                    value={assistRequest}
                    onChange={(e) => setAssistRequest(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void assist("chat"); } }}
                    disabled={!!assistBusy}
                  />
                  <button className="im-btn im-btn-primary im-btn-sm" onClick={() => void assist("chat")} disabled={!!assistBusy || !assistRequest.trim() || !spec.sql}>
                    {assistBusy === "chat" ? "Working…" : "Send"}
                  </button>
                </div>
                {thread.some((m) => m.change && !m.change.undone) && <span className="im-text-description">The query has changed. Press “Save to dashboard” to keep it, or Cancel to drop it.</span>}
              </div>
            </>
          )}
          {(spec.type === "text" || spec.type === "insight") && (
            <label><span className="im-label">Content (markdown)</span>
              <textarea className="im-textarea" rows={6} value={spec.content ?? ""} onChange={(e) => set("content", e.target.value)} />
            </label>
          )}
          {spec.type !== "section" && (
            <div>
              <span className="im-label">Preview</span>
              <div className="editor-preview">
                <WidgetBody spec={spec} rows={rows} />
              </div>
            </div>
          )}
        </div>
        <div className="modal__foot">
          <button className="im-btn im-btn-secondary" onClick={onClose}>Cancel</button>
          <button className="im-btn im-btn-primary" onClick={() => onSave(spec)} disabled={!spec.title.trim() || !!assistBusy} title="Updates this element and saves the dashboard">Save to dashboard</button>
        </div>
      </div>
    </div>
  );
}


/** Per-element time window: follow the dashboard period, ignore it, or pin a fixed window. */
function PeriodField({ value, onChange }: { value: WidgetPeriod | undefined; onChange: (v: WidgetPeriod | undefined) => void }) {
  const mode = !value || value === "inherit" ? "inherit" : value === "all" ? "all" : "fixed";
  const fixed = typeof value === "object" ? value : null;
  const [start, setStart] = useState(fixed?.start ?? "");
  const [end, setEnd] = useState(fixed?.end ? addDays(fixed.end, -1) : "");
  const apply = (a: string, b: string) => { if (ISO_DATE.test(a) && ISO_DATE.test(b) && a <= b) onChange({ start: a, end: addDays(b, 1) }); };
  return (
    <div className="editor-grid">
      <label><span className="im-label">Time window</span>
        <select className="im-select" value={mode} onChange={(e) => { const v = e.target.value; if (v === "inherit") onChange(undefined); else if (v === "all") onChange("all"); else apply(start, end); }}>
          <option value="inherit">Follow the dashboard period</option>
          <option value="all">All time (ignore the period)</option>
          <option value="fixed">Fixed window</option>
        </select>
      </label>
      {mode === "fixed" && (
        <>
          <label><span className="im-label">From</span><input className="im-input" type="date" value={start} onChange={(e) => { setStart(e.target.value); apply(e.target.value, end); }} /></label>
          <label><span className="im-label">To (inclusive)</span><input className="im-input" type="date" value={end} onChange={(e) => { setEnd(e.target.value); apply(start, e.target.value); }} /></label>
        </>
      )}
      {mode !== "fixed" && <span className="im-text-description" style={{ alignSelf: "end", paddingBottom: "0.5rem" }}>{mode === "inherit" ? "The element shows the window chosen in the period bar." : "Lifetime numbers, whatever the period bar shows."}</span>}
    </div>
  );
}
