import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ensureReady } from "@/lib/schema";
import { hasWorkspaceHeader, llmMode, llmModel } from "@/lib/claude";
import { givenUp, liveReadingEnabled, pendingReads, settlingIndustries } from "@/lib/live-classify";

export const dynamic = "force-dynamic";

// Every open dashboard asks for this, and counting what waits scans the comments: once a minute is enough.
// While an industry's corrections wait to be applied its rows cannot be counted, and the count used to read
// empty: a reading in progress looked finished. The last real count for it is kept and it is named in "settling".
type Waiting = { rows: Awaited<ReturnType<typeof pendingReads>>; settling: string[] };
const g = globalThis as unknown as { __siWaiting2?: { at: number; v: Waiting } };
async function waitingRows(db: Awaited<ReturnType<typeof getDb>>): Promise<Waiting> {
  if (g.__siWaiting2 && Date.now() - g.__siWaiting2.at < 60_000) return g.__siWaiting2.v;
  const last = g.__siWaiting2?.v;
  let v: Waiting;
  try {
    const settling = await settlingIndustries(db);
    const rows = await pendingReads(db);
    for (const id of settling) {
      const kept = last?.rows.find((r) => r.industry === id);
      if (kept && !rows.some((r) => r.industry === id)) rows.push(kept);
    }
    v = { rows, settling };
  } catch {
    // A count that failed is not a count of zero.
    v = last ?? { rows: [], settling: ["unknown"] };
  }
  g.__siWaiting2 = { at: Date.now(), v };
  return v;
}

export async function GET(req: Request) {
  try {
    await ensureReady();
    const db = await getDb();
    // ?runs=1: the latest runs of the upkeep job, newest first. A run with no end was cut off by the host;
    // "handed" says how starting the next run went.
    if (new URL(req.url).searchParams.get("runs")) {
      const runs = await db.query(`SELECT chain, n, started_at, ended_at, ms, outcome, handed, detail, query FROM upkeep_runs ORDER BY id DESC LIMIT 80`);
      return NextResponse.json({ ok: true, runs });
    }
    const [p] = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM posts_raw");
    const [c] = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM comments_raw");
    const waiting = await waitingRows(db);
    return NextResponse.json({
      ok: true,
      db: db.kind,
      posts: p.n,
      comments: c.n,
      llm: llmMode(),
      model: llmModel(),
      workspaceHeader: hasWorkspaceHeader(),
      // New posts and comments waiting for the model's reading (run /api/cron/upkeep), and whether it can read them.
      // settling: industries whose corrections are being applied; their count is the last real one, or missing.
      // givenUp: rows the model gave no answer for in three rounds; they keep the word rules' labels.
      newRows: { reader: liveReadingEnabled(), waiting: waiting.rows, settling: waiting.settling, givenUp: await givenUp(db).catch(() => 0) },
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
