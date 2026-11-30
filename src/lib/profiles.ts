import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Db } from "./db";

/**
 * Category profiles: how one industry is talked about. The dashboard was built on one category
 * and its six ways of judging a product; another category is judged on other things and calls
 * things by other names. A profile (data/seed/profiles/<industry>.json, drafted by
 * scripts/make_profiles.py and read by a person) gives an industry its own:
 *  - terms: what a tracked name is, what it offers, what a person does when they commit;
 *  - dimensions: the five to seven things people judge it on, in place of the six attributes;
 *  - buying: what a comment signalling commitment looks like;
 *  - harm: the kinds of harm worth watching, or that harm is not a lens for this category.
 * An industry without a profile uses DEFAULT_PROFILE, the general product dimensions.
 *
 * The dimensions and harm kinds are copied into the industry_dimensions table so the boxes can
 * label them (the dims and harm_kinds views and dim_label(), harm_label() in schema.ts): no query
 * and no code names a category's dimensions. The reader (live-classify.ts) takes the same lists.
 */
export interface Dimension { key: string; label: string; about: string }
export interface Profile {
  industry: string;
  /** "draft" until a person who knows the category has read it. */
  status: string;
  terms: { entity: string; offer: string; offers: string; commit: string; committed: string };
  dimensions: Dimension[];
  buying: string;
  harm: { applies: boolean; kinds: Dimension[] };
  notes?: string;
  fit?: { sample: number; judging: number; fit_none_of_them: number };
  /** A short stamp of the dimensions and harm kinds: readings made under another stamp are read again. */
  version: string;
  /** True when the industry has a profile file that could not be used. Its stored dimensions and its readings are then left exactly as they are. */
  broken?: boolean;
}

/** The general way of judging a product, used where an industry has no profile of its own. */
const DEFAULT_PROFILE: Omit<Profile, "industry" | "version"> = {
  status: "default",
  terms: { entity: "brand", offer: "product", offers: "products", commit: "buy", committed: "bought" },
  dimensions: [
    { key: "price", label: "Price and value", about: "What it costs or whether it is worth the money: too expensive, cheap, a good deal, worth it, a discount." },
    { key: "efficacy", label: "How well it works", about: "How well it does its main job, the result it gives." },
    { key: "ease", label: "Ease of use", about: "How easy, quick, comfortable or convenient it is to use or handle." },
    { key: "durability", label: "Durability", about: "How long it, its parts or its result last; breaking or wearing out." },
    { key: "safety", label: "Safety and comfort", about: "Harm or gentleness to the user." },
    { key: "service", label: "Service and availability", about: "Getting it or getting help: where it is sold, stock, delivery, customer service, returns." },
  ],
  buying: "A comment that signals a purchase being considered or just made: asks where to get it, what it costs, for a link or a code; says they need it, want it, will buy it or try it, or just bought it.",
  harm: {
    applies: true,
    kinds: [
      { key: "irritation", label: "Irritation or a reaction", about: "A reaction that is not an injury." },
      { key: "injury", label: "Injury", about: "Damage to the body." },
      { key: "pain", label: "Pain", about: "It hurts to use, with no injury or reaction described." },
      { key: "allergy", label: "Allergy", about: "An allergic reaction or an intolerance." },
      { key: "worry", label: "A worry, no harm reported", about: "A fear or a question about safety with no harm reported." },
    ],
  },
};

function seedDir() {
  return process.env.SEED_DIR ?? path.join(process.cwd(), "data", "seed");
}
/**
 * The rules a reading is made under, beside the lists themselves. Raise it when the way a
 * dimension is read changes, so readings made the old way are read again.
 * 2: a dimension is kept only when two readings agree, also when it is read again.
 */
const READ_RULES = 2;
const stamp = (p: Pick<Profile, "dimensions" | "harm">) =>
  crypto.createHash("sha1").update(JSON.stringify([READ_RULES, p.dimensions.map((d) => [d.key, d.about]), p.harm.applies, p.harm.kinds.map((d) => [d.key, d.about])])).digest("hex").slice(0, 10);

/** Answers the reader gives that are not dimensions: a profile may not use them as keys. */
const RESERVED = new Set(["none", "other", "design", "missing"]);
const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
function validList(list: unknown, min: number, max: number, reserved: Set<string>): string | null {
  if (!Array.isArray(list) || list.length < min || list.length > max) return `needs ${min} to ${max} entries`;
  const seen = new Set<string>();
  for (const d of list as Array<Partial<Dimension>>) {
    if (!d || !text(d.key, 24) || !/^[a-z][a-z0-9_]*$/.test(d.key!)) return `a key must be a short lower-case word (${JSON.stringify(d?.key)})`;
    if (reserved.has(d.key!)) return `"${d.key}" is a reserved word and cannot be a key`;
    if (seen.has(d.key!)) return `the key "${d.key}" is used twice`;
    if (!text(d.label, 60) || !text(d.about, 600)) return `"${d.key}" needs a label and a description`;
    seen.add(d.key!);
  }
  return null;
}
/** Why a profile file cannot be used, or null when it can. Exported for the profile check. */
export function profileProblem(raw: Partial<Profile> | null | undefined): string | null {
  if (!raw || typeof raw !== "object") return "not an object";
  const t = raw.terms as Partial<Profile["terms"]> | undefined;
  if (!t || !(["entity", "offer", "offers", "commit", "committed"] as const).every((k) => text(t[k], 30))) return "terms need entity, offer, offers, commit and committed";
  const dims = validList(raw.dimensions, 3, 9, RESERVED);
  if (dims) return `dimensions: ${dims}`;
  const harm = raw.harm;
  if (harm !== undefined && (typeof harm !== "object" || harm === null || typeof harm.applies !== "boolean" || !Array.isArray(harm.kinds))) return "harm needs applies (true or false) and kinds (a list)";
  if (harm?.applies) {
    const kinds = validList(harm.kinds, 1, 8, new Set(["none", "other"]));
    if (kinds) return `harm kinds: ${kinds}`;
  }
  return null;
}

const cache = new Map<string, { at: number; profile: Profile }>();
/**
 * The profile of an industry: its own file when there is one, else the default. Read again at most
 * once a minute. A file that cannot be read or does not pass profileProblem() never silently
 * becomes the default: the last good profile is kept if this process has one, and the result is
 * marked `broken` so nothing is re-read or re-labelled on the strength of a mistake in a file.
 */
export function getProfile(industry: string): Profile {
  const hit = cache.get(industry);
  if (hit && Date.now() - hit.at < 60_000) return hit.profile;
  let base: Omit<Profile, "industry" | "version"> = DEFAULT_PROFILE;
  let broken = false;
  try {
    const file = path.join(seedDir(), "profiles", `${industry.replace(/[^a-z0-9-]/gi, "")}.json`);
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<Profile>;
      const problem = profileProblem(raw);
      if (problem) throw new Error(problem);
      base = { status: raw.status ?? "draft", terms: raw.terms!, dimensions: raw.dimensions!, buying: text(raw.buying, 1200) ? raw.buying! : DEFAULT_PROFILE.buying, harm: raw.harm ?? { applies: false, kinds: [] }, notes: raw.notes, fit: raw.fit };
    }
  } catch (e) {
    console.error(`[profiles] the profile of ${industry} cannot be used:`, (e as Error).message);
    broken = true;
    if (hit) base = hit.profile;
  }
  let version: string;
  try {
    version = stamp(base);
  } catch {
    base = DEFAULT_PROFILE; broken = true; version = stamp(DEFAULT_PROFILE);
  }
  const profile: Profile = { ...base, industry, version, ...(broken ? { broken: true } : { broken: undefined }) };
  cache.set(industry, { at: Date.now(), profile });
  return profile;
}

/**
 * Copies every industry's dimensions and harm kinds into industry_dimensions when a profile
 * changed. Industry '*' holds the default, which the labelling functions fall back to. Rows are
 * written over the old ones and the leftovers removed afterwards, so the table is never empty for
 * a reader; an industry whose profile is broken keeps the rows it has.
 */
export async function syncProfiles(db: Db): Promise<void> {
  const inds = await db.query<{ id: string }>(`SELECT id FROM industries`);
  const all = [{ id: "*", profile: { ...DEFAULT_PROFILE, industry: "*", version: stamp(DEFAULT_PROFILE) } as Profile }, ...inds.map((i) => ({ id: i.id, profile: getProfile(i.id) }))];
  const want = crypto.createHash("sha1").update(JSON.stringify(all.map((a) => [a.id, a.profile.status, a.profile.broken ?? false, a.profile.dimensions, a.profile.harm]))).digest("hex").slice(0, 12);
  const have = await db.query<{ value: string }>(`SELECT value FROM app_meta WHERE key = 'profiles_hash'`);
  if (have[0]?.value === want) return;
  const rows: Array<{ industry: string; kind: string; key: string; label: string; about: string; sort: number }> = [];
  const keep: string[] = [];   // industries whose stored rows are left alone
  for (const { id, profile } of all) {
    if (profile.broken) { keep.push(id); continue; }
    // An industry on the default has no rows of its own: the functions fall back to '*'.
    if (id !== "*" && profile.status === "default") continue;
    profile.dimensions.forEach((d, i) => rows.push({ industry: id, kind: "dimension", key: d.key, label: d.label, about: d.about, sort: i }));
    if (profile.harm.applies) profile.harm.kinds.forEach((d, i) => rows.push({ industry: id, kind: "harm", key: d.key, label: d.label, about: d.about, sort: i }));
  }
  const json = JSON.stringify(rows);
  await db.query(
    `INSERT INTO industry_dimensions (industry, kind, key, label, about, sort)
     SELECT t.industry, t.kind, t.key, t.label, t.about, t.sort FROM jsonb_to_recordset($1::jsonb) AS t(industry text, kind text, key text, label text, about text, sort integer)
     ON CONFLICT (industry, kind, key) DO UPDATE SET label = EXCLUDED.label, about = EXCLUDED.about, sort = EXCLUDED.sort`,
    [json],
  );
  await db.query(
    `DELETE FROM industry_dimensions d WHERE d.industry <> ALL($2::text[])
        AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset($1::jsonb) AS t(industry text, kind text, key text) WHERE t.industry = d.industry AND t.kind = d.kind AND t.key = d.key)`,
    [json, keep],
  );
  await db.query(`INSERT INTO app_meta (key, value) VALUES ('profiles_hash', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [want]);
}
