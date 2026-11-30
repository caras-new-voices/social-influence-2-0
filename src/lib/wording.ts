/**
 * The dashboard's wording in the terms of its category. The template speaks of brands, products
 * and buying. A destination, a team or a platform is none of those, so what is SHOWN (titles,
 * descriptions, column headers, written answers) is put in the category's own terms: what a
 * tracked name is, what it offers, and what a person does when they commit (profiles.ts).
 * Only the wording changes: queries, column names and data are untouched, and anything inside
 * quotation marks is left alone, because those are people's own words.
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
    r.push([/\bbrands\b/gi, (m) => like(m, plural(t.entity))], [/\bbrand\b(?! safety)/gi, (m) => like(m, t.entity)]);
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

/** `text` in the category's terms. People's quoted words (between “ and ”) are left as they are. */
export function inVoice(text: string, terms: Terms | null | undefined): string {
  if (!terms || !text) return text;
  const rs = rules(terms);
  if (!rs.length) return text;
  return text.split(/(“[^”]*”)/).map((part) => (part.startsWith("“") ? part : rs.reduce((s, [re, to]) => s.replace(re, to), part))).join("");
}
