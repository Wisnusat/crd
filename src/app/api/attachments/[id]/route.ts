/**
 * Evidence download & inline preview (T09). The only way to read a stored
 * file: the session user must be allowed to see the referral (RLS through
 * withUser). Anyone else gets 404, the same answer as for a missing file, so
 * attachment ids cannot be probed (no IDOR).
 */
import { withUser } from "@/db/client";
import { isAttachmentType } from "@/domain/attachment";
import { getCurrentUser } from "@/lib/auth/session";
import { getAttachmentDownload } from "@/server/attachments/service";
import { getFileStorage } from "@/server/attachments/storage";

const NO_STORE = { "Cache-Control": "private, no-store" };

function contentDisposition(name: string, mode: "attachment" | "inline"): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${mode}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function GET(req: Request, ctx: RouteContext<"/api/attachments/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Silakan login", { status: 401, headers: NO_STORE });

  const { id } = await ctx.params;
  const inlineRequested = new URL(req.url).searchParams.get("inline") === "1";

  let file;
  try {
    file = await getAttachmentDownload({ withUser, storage: getFileStorage() }, user.id, id);
  } catch (err) {
    console.error("attachment download failed", err);
    return new Response("Terjadi kesalahan", { status: 500, headers: NO_STORE });
  }
  if (!file) return new Response("Lampiran tidak ditemukan", { status: 404, headers: NO_STORE });

  const canInline = inlineRequested && isAttachmentType(file.mimeType);
  const mode = canInline ? "inline" : "attachment";
  const csp = canInline
    ? "default-src 'none'; object-src 'self'; frame-ancestors 'self'"
    : "default-src 'none'; sandbox";

  return new Response(new Uint8Array(file.bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": file.mimeType,
      "Content-Length": String(file.bytes.length),
      "Content-Disposition": contentDisposition(file.originalName, mode),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": csp,
    },
  });
}
