import { z } from "zod";

/**
 * Admin mode: a reviewer's note on a box, on a tab of the summary, or on the dashboard as a whole.
 * One note per target, shared by everyone and edited in place. This file is safe for the browser.
 */
export const NOTE_KINDS = ["box", "tab", "dashboard"] as const;
export const VERDICTS = ["keep", "edit", "remove"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const VERDICT_LABEL: Record<Verdict, string> = { keep: "Keep", edit: "Edit", remove: "Remove" };
/** Where a fix lands: in the template (every dashboard) or in this dashboard only. */
export const ROUTES = ["template", "dashboard"] as const;
export type NoteRoute = (typeof ROUTES)[number];

export const NoteInputSchema = z.object({
  /** A box id, "tab:<id>" for a tab of the summary, or "dashboard". */
  target: z.string().min(1).max(120),
  kind: z.enum(NOTE_KINDS),
  verdict: z.enum(VERDICTS).nullable(),
  body: z.string().max(4000),
  route: z.enum(ROUTES).nullable(),
  done: z.boolean(),
  author: z.string().max(80),
  /** The box's name in its template and its title when the note was written: they find the box again if its id changes. */
  tkey: z.string().max(160).nullable().optional(),
  title: z.string().max(200).nullable().optional(),
});
export type NoteInput = z.infer<typeof NoteInputSchema>;
export interface BoxNote extends NoteInput { updated_at: string }

export const DASHBOARD_TARGET = "dashboard";
export const tabTarget = (id: string | null) => `tab:${id ?? "five"}`;

/** A note says something: a verdict or some text. An empty one is deleted. */
export const hasContent = (n: Pick<NoteInput, "verdict" | "body">) => !!n.verdict || n.body.trim().length > 0;
/** An Edit or Remove on a box that came from a template must say where the fix lands. */
export const asksRoute = (n: Pick<NoteInput, "kind" | "verdict" | "tkey">) => n.kind === "box" && !!n.tkey && (n.verdict === "edit" || n.verdict === "remove");
export const missingRoute = (n: Pick<NoteInput, "kind" | "verdict" | "tkey" | "route" | "done">) => !n.done && asksRoute(n) && !n.route;
