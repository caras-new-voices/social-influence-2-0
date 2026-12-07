import { boxKey, type WidgetSpec } from "./widgets";

/** One part of a summary: a heading, the boxes under it, how many boxes sit behind it, and the section to open for the detail. */
export interface SummaryPart { heading: string; sectionId: string | null; boxes: WidgetSpec[]; behind: number }

/** Boxes in the order they are read on the page: top to bottom, then left to right. */
export const ordered = (widgets: WidgetSpec[]) => [...widgets].sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x);

/**
 * The one-page summary of a dashboard: the outcomes and headline measures, then the one box that
 * answers each section's question. A box belongs to the summary when its title starts with
 * "The answer" or "The three outcomes"; the first section also gives its first KPI box.
 * Dashboards without such boxes have no summary.
 */
export function summaryParts(widgets: WidgetSpec[]): SummaryPart[] {
  const parts: SummaryPart[] = [];
  let section: WidgetSpec | null = null;
  let group: WidgetSpec[] = [];
  const close = () => {
    const boxes = group.filter((w) => /^the (answer|three outcomes)\b/i.test(boxKey(w)));
    const kpi = parts.length === 0 ? group.find((w) => w.type === "kpi") : undefined;
    if (kpi) boxes.push(kpi);
    if (boxes.length) parts.push({ heading: section?.title ?? "The headline numbers", sectionId: section?.id ?? null, boxes, behind: group.filter((w) => !boxes.includes(w) && w.type !== "text").length });
  };
  for (const w of ordered(widgets)) {
    if (w.type === "section") { close(); section = w; group = []; } else group.push(w);
  }
  close();
  return parts;
}

/** A leader's summary: for each question they ask first, the boxes of this dashboard that answer it. */
export function leaderParts(widgets: WidgetSpec[], asks: Array<{ question: string; titles: string[] }>): SummaryPart[] {
  const list = ordered(widgets);
  const sectionOf = (w: WidgetSpec) => {
    let section: WidgetSpec | null = null;
    for (const x of list) { if (x.type === "section") section = x; if (x.id === w.id) break; }
    return section?.id ?? null;
  };
  return asks
    .map((a) => ({ heading: a.question, boxes: a.titles.map((t) => list.find((w) => boxKey(w) === t)).filter((w): w is WidgetSpec => !!w) }))
    .filter((p) => p.boxes.length)
    .map((p) => ({ ...p, sectionId: sectionOf(p.boxes[0]), behind: 0 }));
}

