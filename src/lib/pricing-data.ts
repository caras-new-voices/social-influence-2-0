import type { PeriodWindow } from "./period";
import type { PricingCounts } from "./pricing";
import { runWidgetQuery } from "./query";
import { runForDashboard } from "./scope";
import type { DashboardRecord } from "./widgets";

/** What a report is made of, for its cost estimate: posts by platform and kind, and comments, for the dashboard's brands in a window. */
export async function pricingCounts(dashboard: DashboardRecord, window: PeriodWindow): Promise<PricingCounts> {
  return runForDashboard(dashboard, async () => {
    const posts = await runWidgetQuery(
      `SELECT lower(coalesce(platform, 'unknown')) AS platform, CASE WHEN post_type = 'video' THEN 'video' WHEN post_type = 'image' THEN 'image' ELSE 'other' END AS kind,
              count(*)::int AS posts, count(*) FILTER (WHERE coalesce(text, '') <> '')::int AS captions, coalesce(sum(comments), 0)::bigint AS reported
       FROM posts GROUP BY 1, 2`, 500, window);
    if (!posts.ok) throw new Error(posts.error);
    const comments = await runWidgetQuery(`SELECT count(*)::int AS n FROM comments`, 1, window);
    if (!comments.ok) throw new Error(comments.error);
    return {
      posts: posts.rows.map((r) => ({ platform: String(r.platform), kind: r.kind as "video" | "image" | "other", posts: Number(r.posts) })),
      captions: posts.rows.reduce((s, r) => s + Number(r.captions), 0),
      commentsReported: posts.rows.reduce((s, r) => s + Number(r.reported), 0),
      commentsLoaded: Number(comments.rows[0]?.n ?? 0),
    };
  });
}
