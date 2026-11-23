import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { setSessionCookie } from "@/lib/auth";
import { safeNextPath } from "@/lib/redirect";

const body = z.object({ email: z.string().email(), password: z.string().min(1), next: z.string().nullish() });
// Compared against when the user does not exist, so response timing stays similar.
const DUMMY = bcrypt.hashSync("not-a-real-password", 10);

/**
 * Two ways in. The sign-in page sends JSON from JavaScript. If the page's JavaScript did not load, the browser
 * sends a plain form post instead; that gets a redirect (to the page, or back to the sign-in page with an error)
 * rather than raw JSON.
 */
export async function POST(req: Request) {
  const isForm = (req.headers.get("content-type") ?? "").includes("application/x-www-form-urlencoded");
  let raw: unknown;
  if (isForm) {
    const f = await req.formData().catch(() => null);
    raw = f ? { email: f.get("email"), password: f.get("password"), next: f.get("next") || null } : null;
  } else {
    raw = await req.json().catch(() => null);
  }
  const parsed = body.safeParse(raw);
  const nextRaw = parsed.success ? parsed.data.next : (raw as { next?: unknown } | null)?.next;
  const back = (error: string, status: number) => {
    if (!isForm) return NextResponse.json({ error }, { status });
    const next = typeof nextRaw === "string" ? safeNextPath(nextRaw) : null;
    const q = new URLSearchParams({ error: "1", ...(next && next !== safeNextPath(null) ? { next } : {}) });
    return NextResponse.redirect(new URL(`/login?${q}`, req.url), 303);
  };

  if (!parsed.success) return back("Invalid input", 400);
  const { email, password, next } = parsed.data;
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY);
  if (!user || !user.active || !ok) {
    await audit(user?.id ?? null, "login.failed", email.toLowerCase());
    return back("Invalid email or password", 401);
  }
  await audit(user.id, "login.ok");
  const res = isForm
    ? NextResponse.redirect(new URL(safeNextPath(next), req.url), 303)
    : NextResponse.json({ redirect: safeNextPath(next) });
  await setSessionCookie(res, user.id);
  return res;
}
