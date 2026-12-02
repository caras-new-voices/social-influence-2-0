import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ensureReady } from "@/lib/schema";
import { hasWorkspaceHeader, llmMode, llmModel } from "@/lib/claude";
import { givenUp, liveReadingEnabled, pendingReads } from "@/lib/live-classify";

export const dynamic = "force-dynamic";

// Every open dashboard asks for this, and counting what waits scans the comments: once a minute is enough.
const g = globalThis as unknown as { __siWaiting?: { at: number; rows: Awaited<ReturnType<typeof pendingReads>> } };
async function waitingRows(db: Awaited<ReturnType<typeof getDb>>) {
  if (g.__siWaiting && Date.now() - g.__siWaiting.at < 60_000) return g.__siWaiting.rows;
  const rows = await pendingReads(db).catch(() => []);
  g.__siWaiting = { at: Date.now(), rows };
  return rows;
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
    return NextResponse.json({
      ok: true,
      db: db.kind,
      posts: p.n,
      comments: c.n,
      llm: llmMode(),
      model: llmModel(),
      workspaceHeader: hasWorkspaceHeader(),
      // New posts and comments waiting for the model's reading (run /api/cron/upkeep), and whether it can read them.
      // givenUp: rows the model gave no answer for in three rounds; they keep the word rules' labels.
      newRows: { reader: liveReadingEnabled(), waiting: await waitingRows(db), givenUp: await givenUp(db).catch(() => 0) },
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
