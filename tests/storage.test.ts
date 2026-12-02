import { afterEach, describe, expect, it } from "vitest";
import { readStoredFile, removeFiles, writeFiles } from "@/services/attachments";
import { setStoreForTests, store, type FileStore } from "@/services/storage";

function memoryStore() {
  const m = new Map<string, Buffer>();
  const s: FileStore = {
    async put(k, b) {
      if (m.has(k)) throw new Error("exists");
      m.set(k, b);
    },
    async get(k) {
      const b = m.get(k);
      if (!b) throw new Error("missing");
      return b;
    },
    async remove(k) {
      m.delete(k);
    },
  };
  return { m, s };
}
const stored = (k: string) => ({ fileName: "a.png", contentType: "image/png", sizeBytes: 1, storageKey: k, sha256: "x" });
const KEY1 = "a".repeat(32) + ".png";
const KEY2 = "b".repeat(32) + ".png";

afterEach(() => setStoreForTests(undefined));

describe("storage backend", () => {
  it("attachments use whatever store is configured, not the disk", async () => {
    const { m, s } = memoryStore();
    setStoreForTests(s);
    await writeFiles([{ name: "a.png", bytes: Buffer.from("hi") }], [stored(KEY1)]);
    expect([...m.keys()]).toEqual([KEY1]);
    expect((await readStoredFile(KEY1)).toString()).toBe("hi");
    await removeFiles([KEY1]);
    expect(m.size).toBe(0);
  });

  it("removes files already written when a later write fails", async () => {
    const { m, s } = memoryStore();
    setStoreForTests(s);
    await s.put(KEY2, Buffer.from("taken")); // second write will collide
    await expect(
      writeFiles(
        [{ name: "a.png", bytes: Buffer.from("1") }, { name: "b.png", bytes: Buffer.from("2") }],
        [stored(KEY1), stored(KEY2)],
      ),
    ).rejects.toThrow();
    expect([...m.keys()]).toEqual([KEY2]); // KEY1 cleaned up, the pre-existing file untouched
  });

  it("rejects a key that is not a random hex name", async () => {
    setStoreForTests(memoryStore().s);
    await expect(readStoredFile("../secret.png")).rejects.toThrow("invalid storage key");
  });

  it("defaults to local disk, and gcs needs a bucket name", async () => {
    expect(store()).toBeDefined();
    const { env } = await import("@/lib/env");
    expect(env().STORAGE_BACKEND).toBe("local");
    const old = { ...process.env };
    process.env.STORAGE_BACKEND = "gcs";
    delete process.env.GCS_BUCKET;
    const { vi } = await import("vitest");
    vi.resetModules();
    const fresh = await import("@/lib/env");
    expect(() => fresh.env()).toThrow(/GCS_BUCKET/);
    process.env.GCS_BUCKET = "my-bucket";
    vi.resetModules();
    expect((await import("@/lib/env")).env().GCS_BUCKET).toBe("my-bucket");
    process.env = old;
  });
});
