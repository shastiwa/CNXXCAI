import { NextResponse } from "next/server";

/** Open-redirect guard: only same-origin rooted paths are allowed after login. */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(next)) return fallback;
  return next;
}

/**
 * 303 redirect to a path on this site. The Location is relative on purpose: the dev server reports its own host
 * name (localhost) in `req.url`, so an absolute URL built from it would send someone who opened the app by
 * computer name or a public address to the wrong place. The browser resolves a relative Location against the
 * address it actually used.
 */
export function seeOther(path: string): NextResponse {
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\") || /[\r\n]/.test(path)) {
    throw new Error("seeOther needs a path on this site");
  }
  return new NextResponse(null, { status: 303, headers: { location: path } });
}
