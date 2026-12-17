"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { DEFAULT_SECONDS, FALLBACK_SECONDS, RATES, estimate, usd, usdRate, type PricingCounts } from "@/lib/pricing";
import { Shell } from "./Shell";
import { useWorkspace } from "./WorkspaceProvider";

const PLATFORM: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", unknown: "Unknown platform" };
const name = (p: string) => PLATFORM[p] ?? p.charAt(0).toUpperCase() + p.slice(1);
const n = (v: number) => Math.round(v).toLocaleString("en-US");
const length = (s: number) => (s < 60 ? `${s} sec` : `${(s / 60).toFixed(s % 60 ? 1 : 0)} min`);

/**
 * The internal cost estimate of a report: what its comments cost to pull and read, and what
 * analysing its images and videos would cost. Video length is not in the data, so it is assumed
 * per platform and can be changed here; the totals follow.
 */
export function PricingView({ dashboard, counts, error, periodLabel, backQuery }: { dashboard: { id: string; name: string }; counts: PricingCounts | null; error: string | null; periodLabel: string; backQuery: string }) {
  const ws = useWorkspace();
  const [seconds, setSeconds] = useState<Record<string, number>>({});
  const e = useMemo(() => (counts ? estimate(counts, seconds) : null), [counts, seconds]);
  const back = `/dashboard/${dashboard.id}${backQuery ? `?${backQuery}` : ""}`;
  const totalPosts = counts ? counts.posts.reduce((s, p) => s + p.posts, 0) : 0;
  const changed = Object.keys(seconds).length > 0;
  return (
    <Shell
      title={`${dashboard.name}: cost estimate`}
      titleSlot={
        <div className="row" style={{ gap: "0.6rem", minWidth: 0 }}>
          <Link href={back} className="im-btn im-btn-ghost im-btn-sm">← Dashboard</Link>
          <h1 className="truncate">{dashboard.name}: cost estimate</h1>
          <span className="im-badge im-badge-warning">Internal</span>
        </div>
      }
      actions={<button className="im-btn im-btn-secondary" onClick={() => window.print()}>Print or save as PDF</button>}
    >
      <div className="pricing">
        {error || !counts || !e ? (
          <div className="im-card im-card--pad" role="alert">The counts for this report could not be read{error ? `: ${error}` : "."}</div>
        ) : (
          <>
            <section className="pricing__top">
              <div className="im-card im-card--pad pricing__total">
                <span className="im-micro-label">Estimated cost of this report</span>
                <b>{usd(e.total)}</b>
                <span className="im-text-description">{ws.focal}{ws.competitors.length ? ` and ${ws.competitors.length} ${ws.competitors.length === 1 ? "competitor" : "competitors"}` : ""} · {periodLabel} · {n(totalPosts)} posts</span>
              </div>
              <div className="im-card im-card--pad pricing__part">
                <span className="im-micro-label">Already spent: comments</span>
                <b>{usd(e.spent)}</b>
                <span className="im-text-description">{n(e.comments.count)} comments pulled and read with AI.</span>
              </div>
              <div className="im-card im-card--pad pricing__part">
                <span className="im-micro-label">Not done yet: images and video</span>
                <b>{usd(e.wouldCost)}</b>
                <span className="im-text-description">What analysing {n(e.images.count)} images and {n(e.video.count)} videos would cost. Video length is assumed.</span>
              </div>
            </section>

            <section className="ds__section">
              <h2 className="im-text-header">How it adds up</h2>
              <div className="im-card" style={{ overflow: "hidden" }}>
                <table className="tbl pricing__tbl">
                  <thead><tr><th>What</th><th className="num">How many</th><th>Rate</th><th>Assumed length</th><th className="num">Cost</th></tr></thead>
                  <tbody>
                    <tr>
                      <td><b>Comments</b>, pulled and read with AI</td><td className="num">{n(e.comments.count)}</td><td>{usdRate(RATES.commentsPer1000)} per 1,000</td><td>–</td><td className="num">{usd(e.comments.cost)}</td>
                    </tr>
                    <tr>
                      <td><b>Images</b>, one picture per image post</td><td className="num">{n(e.images.count)}</td><td>{usdRate(RATES.image)} per image</td><td>–</td><td className="num">{usd(e.images.cost)}</td>
                    </tr>
                    {e.videos.map((v) => (
                      <tr key={v.platform}>
                        <td><b>{name(v.platform)} video</b>, watched and transcribed</td>
                        <td className="num">{n(v.videos)}</td>
                        <td>{usdRate(RATES.videoFixed)} per video + {usdRate(RATES.videoPerMinute)} per minute = {usdRate(v.perVideo)} each</td>
                        <td>
                          <label className="pricing__len">
                            <input
                              className="im-input" type="number" min={1} max={14400} step={1} value={v.seconds} aria-label={`Assumed length of a ${name(v.platform)} video, in seconds`}
                              onChange={(ev) => { const s = Math.round(Number(ev.target.value)); if (Number.isFinite(s) && s >= 1 && s <= 14400) setSeconds((cur) => ({ ...cur, [v.platform]: s })); }}
                            />
                            <span>seconds ({length(v.seconds)}), {n(v.minutes)} minutes in all</span>
                          </label>
                        </td>
                        <td className="num">{usd(v.cost)}</td>
                      </tr>
                    ))}
                    <tr className="pricing__sum"><td><b>Total</b></td><td /><td /><td>{n(e.video.minutes)} minutes of video assumed</td><td className="num"><b>{usd(e.total)}</b></td></tr>
                  </tbody>
                </table>
              </div>
              {changed && <button className="im-btn im-btn-ghost im-btn-sm" onClick={() => setSeconds({})}>Back to the starting lengths</button>}
              {e.other > 0 && <p className="im-text-description">{n(e.other)} posts are marked as neither image nor video and are not priced.</p>}
            </section>

            <section className="ds__section">
              <h2 className="im-text-header">If every comment were pulled</h2>
              <p className="im-text-description">
                The platforms report {n(e.commentsAll.count)} comments under these posts. We hold {n(e.comments.count)} of them{e.commentsAll.count > 0 ? ` (${Math.round((100 * e.comments.count) / e.commentsAll.count)}%)` : ""}.
                Pulling and reading all of them would cost {usd(e.commentsAll.cost)}, against {usd(e.comments.cost)} for the ones we hold. That would put the whole report at {usd(e.commentsAll.cost + e.wouldCost)}.
              </p>
            </section>

            <section className="ds__section">
              <h2 className="im-text-header">What is counted and what is assumed</h2>
              <ul className="method__limits">
                <li><b>Counted from the data:</b> the number of comments, of image posts and of video posts, for this dashboard&apos;s brands in {periodLabel}. {n(counts.captions)} of the {n(totalPosts)} posts have a caption; reading captions is not priced separately here.</li>
                <li><b>Only posts the dashboard uses.</b> Posts judged not to be about the brand they were filed under are left out of the dashboard, and of this estimate.</li>
                <li><b>Video length is assumed.</b> No post in the data says how long its video is. The estimate starts from {Object.entries(DEFAULT_SECONDS).map(([p, s]) => `${length(s)} for ${name(p)}`).join(", ")}, and {length(FALLBACK_SECONDS)} elsewhere. Change a length in the table and the totals follow. The change is not saved.</li>
                <li><b>A carousel counts as one image.</b> The data does not say how many pictures a post holds. Each extra picture would add {usdRate(RATES.extraImage)}.</li>
                <li><b>Nothing has been analysed.</b> The data holds a link to each post, not the picture or the video itself. The image and video figures are what the analysis would cost, not what was spent.</li>
                <li><b>Rates</b> are the price list from {RATES.from}: {usdRate(RATES.commentsPer1000)} per 1,000 comments, {usdRate(RATES.image)} per image, and {usdRate(RATES.videoFixed)} per video plus {usdRate(RATES.videoPerMinute)} per minute of footage.</li>
                <li><b>Internal.</b> This page is not part of a share link.</li>
              </ul>
            </section>
          </>
        )}
      </div>
    </Shell>
  );
}
