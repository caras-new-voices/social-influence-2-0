import { llmMode } from "./claude";
import { assertCanSpend, complete, recordEstimate, type CompletionMeta } from "./llm";
import type { UsageLine } from "./usage-shared";
import { runWidgetQuery } from "./query";
import { datasetDoc } from "./schema-doc";

export interface AssistWidget {
  title?: string;
  type?: string;
  x?: string;
  y?: string;
  series?: string;
}

export type AssistResult =
  | { mode: "explain"; explanation: string; usage?: UsageLine }
  | { mode: "modify"; sql: string; summary: string; columns: string[]; rowCount: number; warning?: string; usage?: UsageLine }
  /** A turn of the conversation about a query: an answer, and the rewritten query when the person asked for a change. */
  | { mode: "chat"; reply: string; sql?: string; columns?: string[]; rowCount?: number; warning?: string; usage?: UsageLine };

export interface AssistTurn { role: "user" | "assistant"; text: string }

const system = () => `You help an analyst edit the SQL behind a dashboard element in the Social Influence workspace. Postgres only; a single SELECT or WITH statement; no semicolons; never name third-party data providers.

${datasetDoc()}`;

function widgetContext(w: AssistWidget): string {
  return `Element: "${w.title ?? "untitled"}" (type ${w.type ?? "unknown"}${w.x ? `, x column ${w.x}` : ""}${w.y ? `, value column ${w.y}` : ""}${w.series ? `, series column ${w.series}` : ""}).`;
}

function extractSql(text: string): string {
  const fence = /```(?:sql)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fence ? fence[1] : text).trim();
  return body.replace(/;+\s*$/, "");
}

export async function assistSql(input: { mode: "explain" | "modify" | "chat"; sql: string; request?: string; history?: AssistTurn[]; widget: AssistWidget; dashboardId?: string | null }): Promise<AssistResult> {
  const ctx = widgetContext(input.widget);
  const meta: CompletionMeta = { kind: "sql_assist", dashboardId: input.dashboardId ?? null, label: `${input.mode === "explain" ? "Explain query" : `${input.mode === "chat" ? "Query chat" : "Change query"}: ${(input.request ?? "").slice(0, 120)}`} (${input.widget.title ?? "element"})` };
  await assertCanSpend();
  if (llmMode() === "mock") {
    if (input.mode === "explain") {
      const demo =
          "**Demo mode.** With an LLM key configured, this would explain the query in plain language: what rows it reads, how it groups and filters them, and what each output column means.\n\nThis query reads from the dataset tables, groups the rows by the first column and returns one row per group.";
      return { mode: "explain", explanation: demo, usage: await recordEstimate(meta, system() + ctx + input.sql, demo) };
    }
    const res = await runWidgetQuery(input.sql, 5);
    const note = "Demo mode: no LLM key is configured, so the query was left unchanged.";
    if (input.mode === "chat") return { mode: "chat", reply: note, usage: await recordEstimate(meta, system() + ctx + input.sql + (input.request ?? ""), note) };
    return { mode: "modify", sql: input.sql, summary: note, columns: res.ok ? res.columns : [], rowCount: res.ok ? res.rows.length : 0, usage: await recordEstimate(meta, system() + ctx + input.sql + (input.request ?? ""), note + input.sql) };
  }

  if (input.mode === "chat") return chatAboutSql(input, ctx, meta);

  if (input.mode === "explain") {
    const { text, usage } = await complete(
      system(),
      `${ctx}\n\nExplain this SQL to a marketing analyst who does not write SQL. Use plain language, at most 120 words: what data it reads, how it filters and groups, and what each output column means. Use markdown bullets. Do not repeat the SQL.\n\n\`\`\`sql\n${input.sql}\n\`\`\``,
      900,
      meta,
    );
    return { mode: "explain", explanation: text.trim(), usage };
  }

  const request = (input.request ?? "").trim();
  if (!request) throw new Error("Describe the change you want.");
  let attempt = 0;
  let lastError = "";
  let sql = input.sql;
  let spent = 0;
  while (attempt < 2) {
    attempt++;
    const { text, usage: u } = await complete(
      system(),
      `${ctx}\n\nCurrent SQL:\n\`\`\`sql\n${input.sql}\n\`\`\`\n\nRequested change: ${request}\n${lastError ? `\nYour previous attempt failed with: ${lastError}. Fix it.\n` : ""}
Rewrite the SQL to apply the change. Keep the output columns compatible with the element where possible (same column names for x, value and series), unless the change requires otherwise. Reply with exactly two parts: first a one-sentence summary of what changed, then the full new SQL in a \`\`\`sql fenced block. Nothing else.`,
      8000,
      meta,
    );
    // A retry spends again: report the total for the request, with the balance after the last call.
    const usage: UsageLine = { ...u, total: u.total + spent };
    spent += u.total;
    sql = extractSql(text.slice(text.indexOf("```") >= 0 ? text.indexOf("```") : 0));
    const summary = text.slice(0, text.indexOf("```") >= 0 ? text.indexOf("```") : text.length).trim().replace(/^summary:\s*/i, "") || "Query updated.";
    const res = await runWidgetQuery(sql, 500);
    if (res.ok) {
      const warning = res.rows.length === 0 ? "The new query returned no rows." : undefined;
      return { mode: "modify", sql, summary, columns: res.columns, rowCount: res.rows.length, warning, usage };
    }
    lastError = res.error;
  }
  throw new Error(`The assistant could not produce a working query: ${lastError}`);
}

/**
 * One turn of a conversation about a query. The person asks a question or asks for a change; the
 * model answers in plain words and, for a change, gives the whole new query, which is run before it
 * is handed back. A query that fails is sent back to the model once with the error.
 */
async function chatAboutSql(input: { sql: string; request?: string; history?: AssistTurn[]; widget: AssistWidget }, ctx: string, meta: CompletionMeta): Promise<AssistResult> {
  const request = (input.request ?? "").trim();
  if (!request) throw new Error("Ask a question or describe the change you want.");
  const history = (input.history ?? []).slice(-10).map((t) => `${t.role === "user" ? "Analyst" : "You"}: ${t.text.slice(0, 2000)}`).join("\n\n");
  let lastError = "";
  let spent = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { text, usage: u } = await complete(
      system(),
      `${ctx}\n\nCurrent SQL:\n\`\`\`sql\n${input.sql}\n\`\`\`\n${history ? `\nThe conversation so far:\n${history}\n` : ""}\nAnalyst: ${request}\n${lastError ? `\nYour previous query failed with: ${lastError}. Fix it.\n` : ""}
Reply to the analyst, who does not write SQL. Use plain language and short sentences, at most 120 words, with markdown bullets where they help.
- If they ask a question, answer it from the query. Do not include any SQL.
- If they ask for a change, say in one or two sentences what you changed, then give the complete rewritten query in one \`\`\`sql block. Give the whole query, never a fragment. Keep the output column names the element uses (x, value and series columns) unless the change requires otherwise.
- If the request is unclear, ask one short question and include no SQL.`,
      8000,
      meta,
    );
    const usage: UsageLine = { ...u, total: u.total + spent };
    spent += u.total;
    const at = text.indexOf("```");
    const reply = (at >= 0 ? text.slice(0, at) : text).trim();
    if (at < 0) return { mode: "chat", reply: reply || "I have no answer for that.", usage };
    const sql = extractSql(text.slice(at));
    // The same query back means no change was made: an answer that quoted the query.
    if (!sql || sql.replace(/\s+/g, " ") === input.sql.trim().replace(/;+\s*$/, "").replace(/\s+/g, " ")) return { mode: "chat", reply: reply || "The query is unchanged.", usage };
    const res = await runWidgetQuery(sql, 500);
    if (res.ok) return { mode: "chat", reply: reply || "Query updated.", sql, columns: res.columns, rowCount: res.rows.length, warning: res.rows.length === 0 ? "The new query returned no rows." : undefined, usage };
    lastError = res.error;
  }
  throw new Error(`The assistant could not produce a working query: ${lastError}`);
}
