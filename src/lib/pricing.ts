/**
 * The internal cost estimate of a report: what pulling and reading its comments cost, and what
 * analysing its images and videos would cost. The counts come from the dashboard's own data; the
 * rates are the price list below. Nothing here analyses an image or a video: that is a separate
 * module. This file is safe for the browser.
 *
 * What the data cannot tell us, so the estimate assumes it:
 *  - how long a video is (no post carries a duration): a length is assumed per platform;
 *  - how many pictures an image post holds: each is counted as one.
 */
export const RATES = {
  /** The date these prices apply from. Change the numbers here when the price list changes. */
  from: "1 January 2027",
  /** Pulling 1,000 comments and reading them with AI, in US dollars. */
  commentsPer1000: 3.95,
  /** Analysing a single-image post. */
  image: 0.036,
  /** Each extra picture in a carousel (not used yet: the data does not say how many pictures a post holds). */
  extraImage: 0.0026,
  /** A video, whatever its length: the prompt, the analysis output and the cover image. */
  videoFixed: 0.039,
  /** Each minute of footage: the model watching the video, and the transcription. */
  videoPerMinute: 0.033,
};

/** The length assumed for a video, in seconds, by platform. Short-form platforms take the median of real posts; YouTube links are ordinary watch links, so mostly long videos. */
export const DEFAULT_SECONDS: Record<string, number> = { tiktok: 35, instagram: 35, youtube: 480 };
export const FALLBACK_SECONDS = 35;
export const assumedSeconds = (platform: string, overrides: Record<string, number> = {}) => overrides[platform] ?? DEFAULT_SECONDS[platform] ?? FALLBACK_SECONDS;

export interface PricingCounts {
  /** Posts by platform and kind, as the data marks them. */
  posts: Array<{ platform: string; kind: "video" | "image" | "other"; posts: number }>;
  /** Posts with a caption. */
  captions: number;
  /** Comments held and read for these posts. */
  commentsLoaded: number;
  /** Comments the platforms report under these posts, held or not. */
  commentsReported: number;
}

export interface VideoLine { platform: string; videos: number; seconds: number; minutes: number; perVideo: number; cost: number }
export interface Estimate {
  comments: { count: number; cost: number };
  commentsAll: { count: number; cost: number };
  images: { count: number; cost: number };
  videos: VideoLine[];
  video: { count: number; minutes: number; cost: number };
  /** Posts that are neither marked video nor image: not priced. */
  other: number;
  spent: number;
  wouldCost: number;
  total: number;
}

export const videoCost = (seconds: number) => RATES.videoFixed + (RATES.videoPerMinute * seconds) / 60;

export function estimate(c: PricingCounts, seconds: Record<string, number> = {}): Estimate {
  const comments = { count: c.commentsLoaded, cost: (c.commentsLoaded / 1000) * RATES.commentsPer1000 };
  const commentsAll = { count: c.commentsReported, cost: (c.commentsReported / 1000) * RATES.commentsPer1000 };
  const imageCount = c.posts.filter((p) => p.kind === "image").reduce((s, p) => s + p.posts, 0);
  const images = { count: imageCount, cost: imageCount * RATES.image };
  const videos = c.posts.filter((p) => p.kind === "video" && p.posts > 0).sort((a, b) => b.posts - a.posts).map((p) => {
    const s = assumedSeconds(p.platform, seconds);
    return { platform: p.platform, videos: p.posts, seconds: s, minutes: (p.posts * s) / 60, perVideo: videoCost(s), cost: p.posts * videoCost(s) };
  });
  const video = { count: videos.reduce((s, v) => s + v.videos, 0), minutes: videos.reduce((s, v) => s + v.minutes, 0), cost: videos.reduce((s, v) => s + v.cost, 0) };
  const other = c.posts.filter((p) => p.kind === "other").reduce((s, p) => s + p.posts, 0);
  const wouldCost = images.cost + video.cost;
  return { comments, commentsAll, images, videos, video, other, spent: comments.cost, wouldCost, total: comments.cost + wouldCost };
}

export const usd = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A rate, which can be a fraction of a cent. */
export const usdRate = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
