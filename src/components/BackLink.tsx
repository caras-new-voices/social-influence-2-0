"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * "Back" on a page reached from somewhere in the app: returns to where the person came from (the dashboard,
 * at the place they were), and falls back to `href` when the page was opened directly or in a new tab.
 */
export function BackLink({ href }: { href: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className="im-btn im-btn-ghost im-btn-sm"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        let cameFromApp = false;
        try { cameFromApp = !!document.referrer && new URL(document.referrer).origin === window.location.origin; } catch { /* no referrer */ }
        // A click inside the app does not set the referrer, so the history length is the other sign.
        if (cameFromApp || window.history.length > 1) { e.preventDefault(); router.back(); }
      }}
    >
      ← Back
    </Link>
  );
}
