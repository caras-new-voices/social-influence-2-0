import { NextResponse } from "next/server";
import { getDashboard } from "@/lib/dashboards";
import { clearDoneNotes, listNotes, saveNote } from "@/lib/notes";
import { NoteInputSchema } from "@/lib/notes-shared";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Admin mode: the notes of a dashboard. */
export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!(await getDashboard(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ notes: await listNotes(id) });
}

/** Saves the one note of a box, a tab or the dashboard. A note with no verdict and no text is removed. */
export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = NoteInputSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  if (!(await getDashboard(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ note: await saveNote(id, parsed.data) });
}

/** Clears the notes ticked done. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  await clearDoneNotes(id);
  return NextResponse.json({ notes: await listNotes(id) });
}
