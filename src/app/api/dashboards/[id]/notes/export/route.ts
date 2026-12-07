import { getDashboard } from "@/lib/dashboards";
import { exportNotes } from "@/lib/notes";
import { periodFromParams } from "@/lib/period";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };

/** The dashboard's open notes as one Markdown file for Claude. ?period= and ?market= as on the dashboard; ?download=1 saves it as a file. */
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const dashboard = await getDashboard(id);
  if (!dashboard) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const period = periodFromParams(url.searchParams) ?? dashboard.period ?? { mode: "all" as const };
  // Behind a proxy the request's own address is the inner one: the forwarded host is what the reviewer sees.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const origin = host ? `${req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "")}://${host}` : url.origin;
  const text = await exportNotes({ dashboard, period, origin, by: url.searchParams.get("by")?.slice(0, 80) || undefined });
  const name = dashboard.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "dashboard";
  const headers: Record<string, string> = { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" };
  if (url.searchParams.get("download") === "1") headers["Content-Disposition"] = `attachment; filename="${name}-comments-${new Date().toISOString().slice(0, 10)}.md"`;
  return new Response(text, { headers });
}
