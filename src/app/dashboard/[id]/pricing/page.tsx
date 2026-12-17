import { notFound } from "next/navigation";
import { PricingView } from "@/components/PricingView";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import { scopeOrDefault, workspaceFor } from "@/lib/catalog";
import { getDashboard } from "@/lib/dashboards";
import { formatWindow, periodFromParams, periodToParams, resolveWindow } from "@/lib/period";
import { pricingCounts } from "@/lib/pricing-data";
import "@/app/reports.css";

export const dynamic = "force-dynamic";

/** The internal cost estimate of a report, for the period in the address (?period=, ?market=) or the dashboard's own. */
export default async function PricingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const dashboard = await getDashboard(id);
  if (!dashboard) notFound();
  const one = (k: string) => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v) ?? null; };
  const period = periodFromParams({ get: one }) ?? dashboard.period ?? { mode: "all" as const };
  const window = resolveWindow(period);
  let counts = null, error: string | null = null;
  try { counts = await pricingCounts(dashboard, window); } catch (e) { error = (e as Error).message; }
  const query = new URLSearchParams(Object.entries(periodToParams(period)).filter(([k, v]) => !(k === "period" && v === "all"))).toString();
  return (
    <WorkspaceProvider workspace={workspaceFor(scopeOrDefault(dashboard.scope))}>
      <PricingView dashboard={{ id: dashboard.id, name: dashboard.name }} counts={counts} error={error} periodLabel={formatWindow(window)} backQuery={query} />
    </WorkspaceProvider>
  );
}
