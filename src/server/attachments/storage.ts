/**
 * Evidence files on local disk (T09). Files live in STORAGE_DIR, outside
 * public/, so Next.js never serves them; they are read only by the
 * access-checked download route.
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

let defaultStorage: FileStorage | undefined;

/** Storage in STORAGE_DIR (default ./storage). */
export function getFileStorage(): FileStorage {
  defaultStorage ??= createFileStorage(process.env.STORAGE_DIR || "./storage");
  return defaultStorage;
}
