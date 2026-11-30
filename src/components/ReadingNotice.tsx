"use client";
import { useEffect, useState } from "react";
import { useWorkspace } from "./WorkspaceProvider";

interface Waiting { industry: string; posts: number; comments: number }

/**
 * Says so when new posts or comments of the dashboard's industry are still being read by the
 * model. Until they are, comment figures are not final: an unread comment counts as a comment
 * about the brand with no dimension, so rates per 1,000 are understated and move as the reading
 * goes on. Checked when the page opens and every two minutes while rows wait.
 */
export function ReadingNotice() {
  const ws = useWorkspace();
  const industry = ws.industry?.id;
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  useEffect(() => {
    if (!industry) return;
    let live = true;
    let timer: number | undefined;
    const check = () => {
      fetch("/api/status").then((r) => r.json()).then((j: { newRows?: { reader?: boolean; waiting?: Waiting[] } }) => {
        if (!live) return;
        const w = j.newRows?.reader ? j.newRows.waiting?.find((x) => x.industry === industry) ?? null : null;
        setWaiting(w && w.posts + w.comments > 0 ? w : null);
        if (w && w.posts + w.comments > 0) timer = window.setTimeout(check, 120_000);
      }).catch(() => {});
    };
    check();
    return () => { live = false; if (timer) window.clearTimeout(timer); };
  }, [industry]);
  if (!waiting) return null;
  const parts = [waiting.posts ? `${waiting.posts.toLocaleString()} new posts` : "", waiting.comments ? `${waiting.comments.toLocaleString()} new comments` : ""].filter(Boolean).join(" and ");
  return (
    <div className="reading no-print" role="status">
      <span className="spinner" aria-hidden="true" />
      <span><b>Still reading {parts} for {ws.industry?.name ?? "this category"}.</b> Figures built on comments are not final until that is done: they will move as the reading goes on.</span>
    </div>
  );
}
