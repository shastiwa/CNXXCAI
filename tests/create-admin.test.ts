import bcrypt from "bcryptjs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
// @ts-expect-error plain ESM script, no types
import { createAdmin } from "../scripts/create-admin.mjs";

const EMAIL = "First.Admin@Example.test";
const clean = async () => {
  await db.auditLog.deleteMany({ where: { target: "first.admin@example.test" } });
  await db.user.deleteMany({ where: { email: "first.admin@example.test" } });
};
beforeEach(clean);
afterAll(clean);

describe("create-admin script", () => {
  it("creates an active admin with a hashed password and lowercase email", async () => {
    await createAdmin(db, { email: ` ${EMAIL} `, password: "a-long-test-password" });
    const u = await db.user.findUniqueOrThrow({ where: { email: "first.admin@example.test" } });
    expect(u).toMatchObject({ role: "ADMIN", active: true });
    expect(u.passwordHash).not.toContain("a-long-test-password");
    expect(await bcrypt.compare("a-long-test-password", u.passwordHash)).toBe(true);
    expect(await db.auditLog.count({ where: { action: "user.admin_created", target: u.email } })).toBe(1);
  });

  it("re-running resets the password and re-activates, without a second user", async () => {
    await createAdmin(db, { email: EMAIL, password: "first-password-123" });
    await db.user.update({ where: { email: "first.admin@example.test" }, data: { active: false, role: "CIO" } });
    await createAdmin(db, { email: EMAIL, password: "second-password-123" });
    const all = await db.user.findMany({ where: { email: "first.admin@example.test" } });
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ role: "ADMIN", active: true });
    expect(await bcrypt.compare("second-password-123", all[0].passwordHash)).toBe(true);
  });

  it.each([
    ["short password", { email: EMAIL, password: "short" }, /12 characters/],
    ["no password", { email: EMAIL, password: undefined }, /12 characters/],
    ["bad email", { email: "not-an-email", password: "a-long-test-password" }, /email/],
    ["no email", { email: undefined, password: "a-long-test-password" }, /email/],
  ])("refuses %s and creates nothing", async (_n, input, msg) => {
    await expect(createAdmin(db, input)).rejects.toThrow(msg);
    expect(await db.user.count({ where: { email: "first.admin@example.test" } })).toBe(0);
  });
});
