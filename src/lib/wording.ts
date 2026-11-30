/**
 * The dashboard's wording in the terms of its category. The template speaks of brands, products
 * and buying. A destination, a team or a platform is none of those, so what is SHOWN (titles,
 * descriptions, column headers, written answers) is put in the category's own terms: what a
 * tracked name is, what it offers, and what a person does when they commit (profiles.ts).
 * It is applied to the template's own text only, when a dashboard is built: titles, descriptions
 * and the sentences a query composes (inSqlProse). On the page it is applied to column headings and
 * measure names, which are the template's too. It is never applied to data: a theme's name, a
 * creator's handle, a keyword or a comment is shown exactly as it is.
 */
export interface Terms { entity: string; offer: string; offers: string; commit: string; committed: string; /** What "purchase intent" is called here, when the verb alone reads badly ("support", "fan commitment"). */ intent?: string }

const plural = (w: string) => (/[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`);
const gerund = (v: string) => {
  const [first, ...rest] = v.split(" ");
  const ing = /ie$/.test(first) ? `${first.slice(0, -2)}ying` : /[^aeiou]e$/.test(first) ? `${first.slice(0, -1)}ing` : `${first}ing`;
  return [ing, ...rest].join(" ");
};
const third = (v: string) => {
  const [first, ...rest] = v.split(" ");
  return [plural(first), ...rest].join(" ");
};
/** Keeps the capital of the word being replaced. */
const like = (from: string, to: string) => (from[0] === from[0].toUpperCase() && from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to);

type Rule = [RegExp, (m: string) => string];
const cache = new Map<string, Rule[]>();
function rules(t: Terms): Rule[] {
  const key = JSON.stringify(t);
  let r = cache.get(key);
  if (r) return r;
  r = [];
  if (t.entity && t.entity !== "brand") {
    // "brand-owned" is also a value in the data, and "brand safety" is a term of its own: both keep their word.
    r.push([/\bbrands\b/gi, (m) => like(m, plural(t.entity))], [/\bbrand\b(?![ -]safety|-owned)/gi, (m) => like(m, t.entity)]);
  }
  if (t.offer && t.offer !== "product") {
    r.push([/\bproducts\b/gi, (m) => like(m, t.offers || plural(t.offer))], [/\bproduct\b/gi, (m) => like(m, t.offer)]);
  }
  if (t.commit && t.commit !== "buy") {
    r.push(
      [/\bpurchase intent\b/gi, (m) => like(m, t.intent || `${gerund(t.commit)} intent`)],
      [/\bbuying\b/gi, (m) => like(m, gerund(t.commit))],
      [/\bbought\b/gi, (m) => like(m, t.committed || t.commit)],
      [/\bbuys\b/gi, (m) => like(m, third(t.commit))],
      [/\bbuy\b/gi, (m) => like(m, t.commit)],
    );
  }
  cache.set(key, r);
  return r;
}

/**
 * The sentences a query composes, in the category's terms: every quoted piece of text in the SQL
 * that holds a space (a phrase, not a value such as 'brand' or 'paid') is reworded. Values the
 * query compares with, column names and everything outside quotes are untouched.
 */
export function inSqlProse(sql: string, terms: Terms | null | undefined): string {
  if (!terms || !sql || !rules(terms).length) return sql;
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const q = sql.slice(i).search(/['"]/) + i;
    if (q < i) { out += sql.slice(i); break; }
    if (sql[q] === '"') {
      // A quoted column name: copied as it is, to its closing quote. An apostrophe inside it opens nothing.
      const end = sql.indexOf('"', q + 1);
      const stop = end < 0 ? sql.length : end + 1;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    // The end of the literal: a quote that is not doubled.
    let j = q + 1;
    while (j < sql.length) {
      if (sql[j] === "'") { if (sql[j + 1] === "'") { j += 2; continue; } break; }
      j += 1;
    }
    const body = sql.slice(q + 1, j);
    out += sql.slice(i, q + 1) + (/\s/.test(body) && /[a-z]{3}/i.test(body) ? inVoice(body, terms) : body) + (j < sql.length ? "'" : "");
    i = j + 1;
  }
  return out;
}

/** `text` in the category's terms. People's quoted words (between “ and ”) are left as they are. */
export function inVoice(text: string, terms: Terms | null | undefined): string {
  if (!terms || !text) return text;
  const rs = rules(terms);
  if (!rs.length) return text;
  return text.split(/(“[^”]*”)/).map((part) => (part.startsWith("“") ? part : rs.reduce((s, [re, to]) => s.replace(re, to), part))).join("");
}
