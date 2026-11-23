import { rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/survey/submit/route";
import { db } from "@/lib/db";
import { saveSettings } from "@/services/settings";
import { createInvite } from "@/services/survey";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16, 1)]);
const UPLOADS = path.resolve(process.cwd(), ".test-uploads");

async function wipe() {
  await db.surveyAttachment.deleteMany(); await db.recoveryCase.deleteMany(); await db.surveyResponse.deleteMany();
  await db.incidentLink.deleteMany(); await db.surveyInvite.deleteMany();
  rmSync(UPLOADS, { recursive: true, force: true });
}
beforeEach(async () => { await wipe(); await db.appSetting.deleteMany(); });
afterAll(async () => { await wipe(); await db.appSetting.deleteMany(); });

const mk = async (inc: string) => (await createInvite({ incidentId: inc, supportGroup: "Network", requesterEmail: "r@example.test" })).token;

/** What a browser sends when the page's scripts have not taken over the form. */
function plainPost(token: string, fields: Record<string, string>, files: { name: string; bytes: Buffer }[] = [], t: string | null = token, contentLength?: number) {
  const form = new FormData();
  form.set("token", token);
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  for (const f of files) form.append("files", new File([new Uint8Array(f.bytes)], f.name));
  const q = new URLSearchParams({ plain: "1", ...(t ? { t } : {}) });
  // A real browser always sends Content-Length; a Request built in a test does not, so it can be set here.
  const headers = contentLength === undefined ? undefined : { "content-length": String(contentLength) };
  return POST(new Request(`http://localhost:3000/api/survey/submit?${q}`, { method: "POST", body: form, headers }));
}
// Redirects must be relative (a path), so they work whatever address the browser used. Resolve against a made-up host to prove it.
const BASE = "http://other-host.example:3000";
const where = (r: Response) => {
  const raw = r.headers.get("location")!;
  expect(raw.startsWith("/") && !raw.startsWith("//")).toBe(true);
  return new URL(raw, BASE);
};

describe("plain form post (no JavaScript)", () => {
  it("a good answer saves and redirects to the thank-you page, never JSON", async () => {
    const token = await mk("INC-P1");
    const r = await plainPost(token, { satisfaction: "UNSATISFIED", dissatisfactionReason: "Other", callbackPreference: "EMAIL", productivityLossMin: "15", comments: "slow" }, [{ name: "s.png", bytes: PNG }]);
    expect(r.status).toBe(303);
    expect(where(r).pathname).toBe("/thank-you");
    expect(await db.surveyResponse.findFirstOrThrow({ include: { attachments: true } })).toMatchObject({
      satisfaction: "UNSATISFIED", dissatisfactionReason: "Other", callbackPreference: "EMAIL", productivityLossMin: 15, comments: "slow",
      attachments: [{ fileName: "s.png" }],
    });
    expect(await db.recoveryCase.count()).toBe(1);
  });

  it("a Satisfied answer drops a reason, call back and files that the hidden fields still held", async () => {
    const token = await mk("INC-P2");
    const r = await plainPost(token, { satisfaction: "SATISFIED", dissatisfactionReason: "Other", callbackPreference: "PHONE", comments: "good" }, [{ name: "s.png", bytes: PNG }]);
    expect(where(r).pathname).toBe("/thank-you");
    expect(await db.surveyResponse.findFirstOrThrow({ include: { attachments: true } })).toMatchObject({
      satisfaction: "SATISFIED", dissatisfactionReason: null, callbackPreference: "NONE", attachments: [],
    });
    expect(await db.recoveryCase.count()).toBe(0);
  });

  it("a bad answer goes back to the survey page with a fixed code and saves nothing", async () => {
    const token = await mk("INC-P3");
    for (const bad of [{ satisfaction: "MAYBE" } as Record<string, string>,{ satisfaction: "UNSATISFIED", dissatisfactionReason: "Not a listed reason" }, {}]) {
      const r = await plainPost(token, bad);
      expect(r.status).toBe(303);
      expect(where(r).pathname).toBe(`/survey/${token}`);
      expect(where(r).searchParams.get("e")).toBe("check");
    }
    expect(await db.surveyResponse.count()).toBe(0);
    expect((await db.surveyInvite.findFirstOrThrow()).status).toBe("PENDING");
  });

  it("an already answered survey says 'gone', and the second answer is not saved", async () => {
    const token = await mk("INC-P4");
    await plainPost(token, { satisfaction: "SATISFIED" });
    const again = await plainPost(token, { satisfaction: "UNSATISFIED" });
    expect(where(again).searchParams.get("e")).toBe("gone");
    expect(await db.surveyResponse.count()).toBe(1);
  });

  it("an upload over the limit goes back with 'large' (by size header) or 'check' (by file size) and saves nothing", async () => {
    await saveSettings({ maxFiles: 1, maxFileMb: 1 });
    const token = await mk("INC-P5");
    const big = [{ name: "big.png", bytes: Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]) }];
    expect(where(await plainPost(token, { satisfaction: "UNSATISFIED" }, big, token, 4 * 1024 * 1024)).searchParams.get("e")).toBe("large");
    expect(where(await plainPost(token, { satisfaction: "UNSATISFIED" }, big)).searchParams.get("e")).toBe("check");
    expect(await db.surveyResponse.count()).toBe(0);
  });

  it("only a token-shaped value is used to build the way back; anything else goes to the start page", async () => {
    const token = await mk("INC-P6");
    for (const t of ["https://evil.example/x", "../../etc", "a b", "short", ""]) {
      const r = await plainPost(token, { satisfaction: "MAYBE" }, [], t);
      expect(where(r).pathname).toBe("/");
      expect(where(r).origin).toBe(BASE);
    }
    expect(where(await plainPost(token, { satisfaction: "MAYBE" }, [], null)).pathname).toBe("/");
  });
});

describe("JavaScript submit is unchanged", () => {
  it("still answers JSON with 201, and a bad body with 400 JSON", async () => {
    const token = await mk("INC-P7");
    const ok = await POST(new Request("http://localhost:3000/api/survey/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, satisfaction: "SATISFIED" }) }));
    expect(ok.status).toBe(201);
    expect(ok.headers.get("location")).toBeNull();
    const bad = await POST(new Request("http://localhost:3000/api/survey/submit", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "a=b" }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("Request body must be JSON");
  });
});
