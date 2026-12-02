// Builds prisma/schema.postgres.prisma from prisma/schema.prisma (the single source of truth).
// Dev and tests use SQLite; the cloud image uses this PostgreSQL copy. Run by the Dockerfile; the output is gitignored.
import { readFileSync, writeFileSync } from "node:fs";

const src = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
const out = src.replace(/provider\s*=\s*"sqlite"[^\n]*/, 'provider = "postgresql"');
if (out === src) throw new Error("make-pg-schema: sqlite provider line not found; schema changed?");
writeFileSync(new URL("../prisma/schema.postgres.prisma", import.meta.url), out);
console.log("wrote prisma/schema.postgres.prisma");
