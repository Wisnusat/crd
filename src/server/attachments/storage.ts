/**
 * Evidence files (T09). Two drivers, chosen by STORAGE_DRIVER:
 * - "supabase": a private Supabase Storage bucket, reached only from the
 *   server with the service-role key. The bucket is never public, so files
 *   are read only by the access-checked download route.
 * - "local": STORAGE_DIR on disk, outside public/ (tests and offline dev).
 *
 * Keys are random UUIDs plus an extension chosen from the detected type. A
 * key from the database is re-validated before it touches the file system,
 * so a bad row cannot read or delete files outside the storage folder.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { EXTENSION, type AttachmentType } from "@/domain/attachment";

const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|pdf)$/;

export interface FileStorage {
  newKey(type: AttachmentType): string;
  write(key: string, bytes: Uint8Array): Promise<void>;
  /** File content, or null when it does not exist. */
  read(key: string): Promise<Buffer | null>;
  /** Delete; a missing file is not an error. */
  remove(key: string): Promise<void>;
}

export function isStorageKey(key: string): boolean {
  return KEY_RE.test(key);
}

export function createFileStorage(dir: string): FileStorage {
  const root = path.resolve(dir);
  const publicDir = path.resolve("public");
  if (root === publicDir || root.startsWith(publicDir + path.sep)) {
    throw new Error("STORAGE_DIR must be outside public/");
  }

  function fileOf(key: string): string {
    if (!isStorageKey(key)) throw new Error("invalid storage key");
    return path.join(root, key);
  }

  return {
    newKey: (type) => `${randomUUID()}.${EXTENSION[type]}`,
    async write(key, bytes) {
      const file = fileOf(key);
      await mkdir(root, { recursive: true, mode: 0o700 });
      // "wx": never overwrite an existing file.
      await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
    },
    async read(key) {
      try {
        return await readFile(fileOf(key));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw err;
      }
    },
    async remove(key) {
      await rm(fileOf(key), { force: true });
    },
  };
}

export interface SupabaseStorageConfig {
  /** Project URL, e.g. https://<ref>.supabase.co */
  url: string;
  /** Service-role key. Server only: never send it to the browser. */
  serviceKey: string;
  bucket: string;
}

/** Files in a private Supabase Storage bucket, via its REST API. */
export function createSupabaseStorage(config: SupabaseStorageConfig): FileStorage {
  const base = `${config.url.replace(/\/+$/, "")}/storage/v1`;
  const bucket = encodeURIComponent(config.bucket);
  const headers = { authorization: `Bearer ${config.serviceKey}`, apikey: config.serviceKey };

  function objectUrl(key: string): string {
    if (!isStorageKey(key)) throw new Error("invalid storage key");
    return `${base}/object/${bucket}/${key}`;
  }

  async function fail(op: string, res: Response): Promise<never> {
    // Body may describe the bucket; keep it in server logs only.
    const body = await res.text().catch(() => "");
    throw new Error(`storage ${op} failed: HTTP ${res.status} ${body.slice(0, 200)}`);
  }

  return {
    newKey: (type) => `${randomUUID()}.${EXTENSION[type]}`,
    async write(key, bytes) {
      const res = await fetch(objectUrl(key), {
        method: "POST",
        // "x-upsert: false": never overwrite an existing object.
        headers: { ...headers, "content-type": "application/octet-stream", "x-upsert": "false" },
        body: Buffer.from(bytes),
      });
      if (!res.ok) await fail("write", res);
    },
    async read(key) {
      const res = await fetch(objectUrl(key), { headers });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      // Storage answers a missing object with 404, or 400 + "not_found".
      if (res.status === 404) return null;
      if (res.status === 400) {
        const body = await res.text().catch(() => "");
        if (/not[_ ]found/i.test(body)) return null;
        throw new Error(`storage read failed: HTTP 400 ${body.slice(0, 200)}`);
      }
      return fail("read", res);
    },
    async remove(key) {
      if (!isStorageKey(key)) throw new Error("invalid storage key");
      // Bulk delete ignores missing objects.
      const res = await fetch(`${base}/object/${bucket}`, {
        method: "DELETE",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ prefixes: [key] }),
      });
      if (!res.ok) await fail("remove", res);
    },
  };
}

/** Supabase settings from .env, or an error naming what is missing. */
export function supabaseStorageConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SupabaseStorageConfig {
  const url = env.SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = env.SUPABASE_STORAGE_BUCKET;
  if (!url || !serviceKey || !bucket) {
    throw new Error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_STORAGE_BUCKET must be set");
  }
  return { url, serviceKey, bucket };
}

let defaultStorage: FileStorage | undefined;

/** Storage chosen by STORAGE_DRIVER ("supabase" or "local"). No silent default. */
export function getFileStorage(): FileStorage {
  if (defaultStorage) return defaultStorage;
  const driver = process.env.STORAGE_DRIVER;
  if (driver === "supabase") {
    defaultStorage = createSupabaseStorage(supabaseStorageConfigFromEnv());
  } else if (driver === "local") {
    defaultStorage = createFileStorage(process.env.STORAGE_DIR || "./storage");
  } else {
    throw new Error('STORAGE_DRIVER must be "supabase" or "local"');
  }
  return defaultStorage;
}
