import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/** Where attachment bytes live. The database only keeps the random key. */
export interface FileStore {
  put(key: string, bytes: Buffer): Promise<void>; // must fail if the key already exists
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>; // must not fail if the key is missing
}

// The folder is set at run time (UPLOAD_DIR), so the build must not trace it into the deployment.
const localDir = () => path.resolve(/*turbopackIgnore: true*/ process.cwd(), env().UPLOAD_DIR);

export const localStore: FileStore = {
  async put(key, bytes) {
    await mkdir(localDir(), { recursive: true });
    await writeFile(path.join(/*turbopackIgnore: true*/ localDir(), key), bytes, { flag: "wx" });
  },
  get: (key) => readFile(path.join(/*turbopackIgnore: true*/ localDir(), key)),
  async remove(key) {
    await rm(path.join(/*turbopackIgnore: true*/ localDir(), key), { force: true });
  },
};

/** Private Cloud Storage bucket. Uses the service account of the Cloud Run service (no key file). */
export function gcsStore(bucketName: string): FileStore {
  let bucket: import("@google-cloud/storage").Bucket | undefined;
  const file = async (key: string) => {
    if (!bucket) {
      const { Storage } = await import("@google-cloud/storage");
      bucket = new Storage().bucket(bucketName);
    }
    return bucket.file(key);
  };
  return {
    async put(key, bytes) {
      // ifGenerationMatch: 0 means "only if it does not exist", the same as the local "wx" flag.
      await (await file(key)).save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 } });
    },
    async get(key) {
      const [bytes] = await (await file(key)).download();
      return bytes;
    },
    async remove(key) {
      await (await file(key)).delete({ ignoreNotFound: true });
    },
  };
}

let override: FileStore | undefined;
/** Tests only: swap the store. Pass undefined to go back to the configured one. */
export function setStoreForTests(s: FileStore | undefined) {
  override = s;
}

export function store(): FileStore {
  if (override) return override;
  const e = env();
  return e.STORAGE_BACKEND === "gcs" ? gcsStore(e.GCS_BUCKET!) : localStore;
}
