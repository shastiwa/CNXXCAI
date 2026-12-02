// Creates (or resets the password of) one System Administrator. For the first user in a new environment, because
// the app has no sign-up screen. The password comes from the environment (a Secret Manager secret on Cloud Run),
// is never printed, and must be at least 12 characters.
//   ADMIN_EMAIL=you@company.com ADMIN_PASSWORD=... node scripts/create-admin.mjs
import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";

export async function createAdmin(db, { email, password }) {
  const e = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("ADMIN_EMAIL is missing or not a valid email address");
  if (typeof password !== "string" || password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters");
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await db.user.upsert({
    where: { email: e },
    update: { passwordHash, role: "ADMIN", active: true },
    create: { email: e, passwordHash, role: "ADMIN" },
  });
  await db.auditLog.create({ data: { actorId: user.id, action: "user.admin_created", target: e } });
  return e;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  try {
    const e = await createAdmin(db, { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
    console.log(`Administrator ready: ${e}`);
  } catch (err) {
    console.error(`create-admin failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
