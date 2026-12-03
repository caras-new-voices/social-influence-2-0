import { after, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAuthorized } from "@/lib/imports";
import { pendingReads, readNewRows, rereadDimensions } from "@/lib/live-classify";
import { ensureReady } from "@/lib/schema";
import { classifyPosts } from "@/lib/themes";
import { warmDashboards } from "@/lib/warm";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** How many times a run may call itself to finish the work: enough for a large import, not endless. */
const MAX_CHAIN = 40;
/** A run that fails is tried again this many times in a row. */
const MAX_ERRS = 3;
/** Runs in a row that read nothing while rows wait, before the work is left for the daily job. */
const MAX_IDLE = 3;
/** When a run still going hands over by itself, before the host's 300 seconds cut it off. */
const LIFELINE_MS = 255_000;

/**
 * Upkeep after the data changes (called once a day by the cron in vercel.json, and by an import
 * when it finishes):
 *  1. reads new posts and comments with the model, so a later import is labelled like the first data;
 *  2. applies the corrections that depend on those readings;
 *  3. works out the saved dashboards' boxes, so the first visitor does not wait.
 * Each step has a time budget. While work remains the run calls itself again, up to MAX_CHAIN times.
 * ?warm=0 skips step 3, ?read=0 skips step 1, ?chain=0 stops it calling itself.
 * Every run is logged in upkeep_runs; GET /api/status?runs=1 lists the latest.
 */
async function run(req: Request) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const n = Number(url.searchParams.get("n") ?? 0) || 0;
  // Well inside the host's 300 seconds: the steps below each stop a little after their share, never before.
  const budget = Math.min(200_000, Number(url.searchParams.get("budget") ?? 0) || 200_000);
  const started = Date.now();
  const left = () => budget - (Date.now() - started);
  const log = (m: string) => console.log("[upkeep]", m);
  const errs = Number(url.searchParams.get("errs") ?? 0) || 0;
  const idle = Number(url.searchParams.get("idle") ?? 0) || 0;
  const mayChain = url.searchParams.get("chain") !== "0" && n < MAX_CHAIN;
  const auth = req.headers.get("authorization");
  // The run log: one line per run, written when it starts and again when it ends, with how the hand-over
  // went. A run the host cut off shows as started and never ended; a hand-over the host refused shows its
  // status. Without it a chain that stops leaves no trace anyone can read (GET /api/status?runs=1).
  const chain = url.searchParams.get("c") || Math.random().toString(36).slice(2, 10);
  let runId: number | null = null;
  const note = async (sql: string, params: unknown[]) => {
    if (runId == null) return;
    try { await (await getDb()).query(sql, [...params, runId]); } catch { /* the log must never break a run */ }
  };
  let handed = false;
  /** Starts the next run, once. It does not wait for it: the next run has its own time limit. */
  const handOver = (failed: boolean, idled = false) => {
    if (handed) return;
    handed = true;
    const next = new URL(url);
    next.searchParams.set("n", String(n + 1));
    next.searchParams.set("c", chain);
    if (failed) next.searchParams.set("errs", String(errs + 1));
    else next.searchParams.delete("errs");
    if (idled) next.searchParams.set("idle", String(idle + 1));
    else next.searchParams.delete("idle");
    // The next run answers only when it ends, so giving up waiting after ten seconds is the normal case
    // ("started"). An answer inside ten seconds is a refusal or a run with nothing to do: its status is kept.
    return fetch(next, { method: "POST", headers: auth ? { authorization: auth } : {}, signal: AbortSignal.timeout(10_000) })
      .then((r) => `answered ${r.status}`, (e: Error) => (e.name === "TimeoutError" || e.name === "AbortError" ? "started" : `failed: ${e.message.slice(0, 120)}`))
      .then((how) => note(`UPDATE upkeep_runs SET handed = $1 WHERE id = $2`, [how]));
  };
  // A run that is still going this late is about to be cut off by the host, and a run that is cut off
  // starts nothing: hand over now, so the work does not wait for the daily job.
  const lifeline = mayChain ? setTimeout(() => { log("running late: handing over early"); void handOver(false); }, LIFELINE_MS) : null;
  try {
    await ensureReady();
    const db = await getDb();
    try {
      await db.query(`DELETE FROM upkeep_runs WHERE started_at < now() - interval '30 days'`);
      const [row] = await db.query<{ id: number }>(`INSERT INTO upkeep_runs (chain, n, query) VALUES ($1, $2, $3) RETURNING id`, [chain, n, url.search.slice(0, 300)]);
      runId = Number(row.id);
    } catch { /* the log must never break a run */ }
    const end = (outcome: string, detail: unknown) => note(`UPDATE upkeep_runs SET ended_at = now(), ms = $1, outcome = $2, detail = $3::jsonb WHERE id = $4`, [Date.now() - started, outcome, JSON.stringify(detail ?? null)]);
    // A rehearsal: runs that do no work, hold for a while and hand over, to prove on the host that a chain
    // of runs reaches its end. ?rehearse=12&hold=150 is twelve runs of 150 seconds. It reads and changes nothing.
    const rehearse = Math.min(MAX_CHAIN, Number(url.searchParams.get("rehearse") ?? 0) || 0);
    if (rehearse > 0) {
      const hold = Math.min(240, Math.max(1, Number(url.searchParams.get("hold") ?? 0) || 150));
      await new Promise((r) => setTimeout(r, hold * 1000));
      const again = mayChain && n + 1 < rehearse;
      if (lifeline) clearTimeout(lifeline);
      await end(again ? "continues" : "done", { rehearsal: true, hold });
      if (again) after(() => handOver(false));
      return NextResponse.json({ ok: true, run: n, chain, rehearsal: true, ms: Date.now() - started, continues: again });
    }
    const before = await classifyPosts(db, Math.min(40_000, left()), log);
    // New rows first, then readings made under an earlier version of a category's profile. Both leave their
    // industry waiting for its corrections, which the second classifyPosts applies: neither may run between
    // the other and that, or the industry does not count as settled and its remaining rows are not seen.
    // The reader gets all but a minute of what is left. With 90 seconds held back a run had time for one round
    // of reading and spent as long again on its other steps; with 60 it fits two.
    const readBudget = Math.max(0, left() - 60_000);
    const reading = url.searchParams.get("read") === "0" ? null : await readNewRows(db, readBudget, log);
    const reread = url.searchParams.get("read") === "0" ? null : await rereadDimensions(db, Math.max(0, left() - 35_000), log);
    const applied = await classifyPosts(db, Math.max(5_000, Math.min(40_000, left())), log);
    // Counted again after the corrections: while they were waiting to be applied the industry did not count as
    // settled, its rows were not listed, and the run ended as if nothing was left to read.
    const still = reading?.enabled ? await pendingReads(db) : [];
    if (reading) reading.pending = still;
    const waiting = still.reduce((a, p) => a + p.posts + p.comments, 0) + (reading?.note?.startsWith("The limit") ? -1e9 : 0);
    const settled = !before.pending && !applied.pending && waiting <= 0 && !(reread?.left && reading?.enabled);
    // Warm only once the labels are settled: answers worked out before that would be thrown away.
    const warm = url.searchParams.get("warm") === "0" || !settled || left() < 10_000 ? null : await warmDashboards(left() - 5_000);
    const more = !settled || (warm ? !warm.finished : url.searchParams.get("warm") !== "0");
    // Reading that returns nothing while rows wait (the model is failing) must not loop.
    // "Stuck" needs the reader to have had real time: a run whose first step overran simply tries again.
    const stuck = readBudget > 40_000 && !!reading?.enabled && (waiting > 0 || !!reread?.left) && reading.posts + reading.comments + (reread?.comments ?? 0) + (reread?.posts ?? 0) === 0 && !before.pending && !applied.pending;
    // One run without progress is not proof: its first step may have left the reader no time, or the model
    // had a bad minute. It is tried again, and only MAX_IDLE such runs in a row end the work.
    const again = more && (!stuck || idle < MAX_IDLE) && mayChain;
    if (lifeline) clearTimeout(lifeline);
    await end(again ? (stuck ? "quiet, trying again" : "continues") : stuck ? "stopped: nothing read while rows wait" : reading?.note?.startsWith("The limit") ? "stopped: daily limit" : more ? "stopped: chain limit" : "done",
      { posts: reading?.posts ?? 0, comments: reading?.comments ?? 0, failed: reading?.failed ?? 0, reread: (reread?.comments ?? 0) + (reread?.posts ?? 0), waiting: applied.pending ? null : Math.max(0, waiting), corrections: applied.pending, warmed: warm?.worked ?? null, readBudget });
    // After the response is sent, so this run ends and the next one has its own time limit.
    if (again) after(() => handOver(false, stuck));
    return NextResponse.json({ ok: true, run: n, chain, ms: Date.now() - started, corrections: { pending: applied.pending }, reading, reread, warm, continues: again });
  } catch (e) {
    if (lifeline) clearTimeout(lifeline);
    log(`failed: ${(e as Error).message}`);
    // One failure (a dropped database connection, say) must not end the work: try again, a few times.
    const again = mayChain && errs < MAX_ERRS;
    await note(`UPDATE upkeep_runs SET ended_at = now(), ms = $1, outcome = $2, detail = $3::jsonb WHERE id = $4`, [Date.now() - started, again ? "failed, trying again" : "stopped: failed", JSON.stringify({ error: (e as Error).message.slice(0, 300) })]);
    if (again) after(() => handOver(true));
    return NextResponse.json({ ok: false, error: (e as Error).message, continues: again }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
