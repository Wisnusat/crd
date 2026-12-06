/**
 * Evidence download (T09). The only way to read a stored file: the session
 * user must be allowed to see the referral (RLS through withUser). Anyone
 * else gets 404, the same answer as for a missing file, so attachment ids
 * cannot be probed (no IDOR).
 */
import { withUser } from "@/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { getAttachmentDownload } from "@/server/attachments/service";
import { getFileStorage } from "@/server/attachments/storage";

const NO_STORE = { "Cache-Control": "private, no-store" };

function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function GET(_req: Request, ctx: RouteContext<"/api/attachments/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Silakan login", { status: 401, headers: NO_STORE });

  const { id } = await ctx.params;
  let file;
  try {
    file = await getAttachmentDownload({ withUser, storage: getFileStorage() }, user.id, id);
  } catch (err) {
    console.error("attachment download failed", err);
    return new Response("Terjadi kesalahan", { status: 500, headers: NO_STORE });
  }
  if (!file) return new Response("Lampiran tidak ditemukan", { status: 404, headers: NO_STORE });

  return new Response(new Uint8Array(file.bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": file.mimeType,
      "Content-Length": String(file.bytes.length),
      "Content-Disposition": contentDisposition(file.originalName),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
