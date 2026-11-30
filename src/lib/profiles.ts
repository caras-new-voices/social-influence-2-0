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
const stamp = (p: Pick<Profile, "dimensions" | "harm">) =>
  crypto.createHash("sha1").update(JSON.stringify([p.dimensions.map((d) => [d.key, d.about]), p.harm.applies, p.harm.kinds.map((d) => [d.key, d.about])])).digest("hex").slice(0, 10);

const cache = new Map<string, { at: number; profile: Profile }>();
/** The profile of an industry: its own file when there is one, else the default. Read again at most once a minute. */
export function getProfile(industry: string): Profile {
  const hit = cache.get(industry);
  if (hit && Date.now() - hit.at < 60_000) return hit.profile;
  let base: Omit<Profile, "industry" | "version"> = DEFAULT_PROFILE;
  try {
    const file = path.join(seedDir(), "profiles", `${industry.replace(/[^a-z0-9-]/gi, "")}.json`);
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<Profile>;
      if (Array.isArray(raw.dimensions) && raw.dimensions.length >= 3 && raw.terms) {
        base = { status: raw.status ?? "draft", terms: raw.terms, dimensions: raw.dimensions, buying: raw.buying || DEFAULT_PROFILE.buying, harm: raw.harm ?? { applies: false, kinds: [] }, notes: raw.notes, fit: raw.fit };
      }
    }
  } catch (e) {
    console.error(`[profiles] could not read the profile of ${industry}:`, (e as Error).message);
  }
  const profile: Profile = { industry, ...base, version: stamp(base) };
  cache.set(industry, { at: Date.now(), profile });
  return profile;
}

/**
 * Copies every industry's dimensions and harm kinds into industry_dimensions when a profile
 * changed. Industry '*' holds the default, which the labelling functions fall back to.
 */
export async function syncProfiles(db: Db): Promise<void> {
  const inds = await db.query<{ id: string }>(`SELECT id FROM industries`);
  const all = [{ id: "*", profile: { ...DEFAULT_PROFILE, industry: "*", version: stamp(DEFAULT_PROFILE) } as Profile }, ...inds.map((i) => ({ id: i.id, profile: getProfile(i.id) }))];
  const want = crypto.createHash("sha1").update(JSON.stringify(all.map((a) => [a.id, a.profile.status, a.profile.dimensions, a.profile.harm]))).digest("hex").slice(0, 12);
  const have = await db.query<{ value: string }>(`SELECT value FROM app_meta WHERE key = 'profiles_hash'`);
  if (have[0]?.value === want) return;
  const rows: Array<{ industry: string; kind: string; key: string; label: string; about: string; sort: number }> = [];
  for (const { id, profile } of all) {
    // An industry on the default has no rows of its own: the functions fall back to '*'.
    if (id !== "*" && profile.status === "default") continue;
    profile.dimensions.forEach((d, i) => rows.push({ industry: id, kind: "dimension", key: d.key, label: d.label, about: d.about, sort: i }));
    if (profile.harm.applies) profile.harm.kinds.forEach((d, i) => rows.push({ industry: id, kind: "harm", key: d.key, label: d.label, about: d.about, sort: i }));
  }
  await db.query(`DELETE FROM industry_dimensions`);
  await db.query(
    `INSERT INTO industry_dimensions (industry, kind, key, label, about, sort)
     SELECT t.industry, t.kind, t.key, t.label, t.about, t.sort FROM jsonb_to_recordset($1::jsonb) AS t(industry text, kind text, key text, label text, about text, sort integer)`,
    [JSON.stringify(rows)],
  );
  await db.query(`INSERT INTO app_meta (key, value) VALUES ('profiles_hash', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [want]);
}
