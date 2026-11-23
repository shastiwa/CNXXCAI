import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/auth/login/route";
import { db } from "@/lib/db";

const EMAIL = "logintest@example.test";
const PASSWORD = "correct horse battery";

beforeAll(async () => {
  await db.auditLog.deleteMany({ where: { target: EMAIL } });
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.user.create({ data: { email: EMAIL, passwordHash: await bcrypt.hash(PASSWORD, 4), role: "CIO" } });
});
afterAll(async () => {
  const u = await db.user.findUnique({ where: { email: EMAIL } });
  if (u) await db.auditLog.deleteMany({ where: { actorId: u.id } });
  await db.auditLog.deleteMany({ where: { target: EMAIL } });
  await db.user.deleteMany({ where: { email: EMAIL } });
});

const json = (b: object) => POST(new Request("http://localhost:3000/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }));
const form = (b: Record<string, string>) =>
  POST(new Request("http://localhost:3000/api/auth/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(b).toString() }));
const cookie = (r: Response) => r.headers.get("set-cookie") ?? "";
// Redirects must be relative (a path), so they work whatever address the browser used. Resolve against a made-up host to prove it.
const BASE = "http://other-host.example:3000";
const at = (r: Response) => {
  const raw = r.headers.get("location")!;
  expect(raw.startsWith("/") && !raw.startsWith("//")).toBe(true);
  return new URL(raw, BASE);
};

describe("sign in with JavaScript (JSON)", () => {
  it("good password: session cookie and a redirect path; bad password: 401 and no cookie", async () => {
    const ok = await json({ email: EMAIL, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ redirect: "/dashboard" });
    expect(cookie(ok)).toMatch(/^session=.+HttpOnly/i);
    const bad = await json({ email: EMAIL, password: "nope" });
    expect(bad.status).toBe(401);
    expect(cookie(bad)).toBe("");
    expect((await json({ email: "not-an-email" })).status).toBe(400);
  });
});

describe("sign in without JavaScript (plain form post)", () => {
  it("good password: redirect to the page with a session cookie, never JSON", async () => {
    const r = await form({ email: EMAIL, password: PASSWORD });
    expect(r.status).toBe(303);
    expect(at(r).pathname).toBe("/dashboard");
    expect(cookie(r)).toMatch(/^session=.+HttpOnly/i);
  });

  it("keeps the page the user wanted, but never an outside address", async () => {
    expect(at(await form({ email: EMAIL, password: PASSWORD, next: "/surveys" })).pathname).toBe("/surveys");
    for (const evil of ["https://evil.example/x", "//evil.example", "/\\evil.example"]) {
      const loc = at(await form({ email: EMAIL, password: PASSWORD, next: evil }));
      expect(loc.origin).toBe(BASE);
      expect(loc.pathname).toBe("/dashboard");
    }
  });

  it("wrong password or bad input: back to the sign-in page with an error flag and no cookie", async () => {
    for (const r of [await form({ email: EMAIL, password: "nope" }), await form({ email: "nobody@example.test", password: "x" }), await form({ email: "bad" })]) {
      expect(r.status).toBe(303);
      const loc = at(r);
      expect(loc.pathname).toBe("/login");
      expect(loc.searchParams.get("error")).toBe("1");
      expect(cookie(r)).toBe("");
    }
    const keep = at(await form({ email: EMAIL, password: "nope", next: "/cases" }));
    expect(keep.searchParams.get("next")).toBe("/cases");
    expect(at(await form({ email: EMAIL, password: "nope", next: "https://evil.example" })).searchParams.has("next")).toBe(false);
  });

  it("a deactivated user cannot sign in either way", async () => {
    await db.user.update({ where: { email: EMAIL }, data: { active: false } });
    expect((await json({ email: EMAIL, password: PASSWORD })).status).toBe(401);
    expect((await form({ email: EMAIL, password: PASSWORD })).headers.get("location")).toContain("error=1");
    await db.user.update({ where: { email: EMAIL }, data: { active: true } });
  });
});
