import { describe, expect, it } from "vitest";
import {
  checkEdit,
  checkUpload,
  DEFAULT_LIMITS,
  limitsFromConfig,
  safeDisplayName,
  sniffFileType,
} from "@/domain/attachment";

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const PDF = new TextEncoder().encode("%PDF-1.7\n");
const HTML = new TextEncoder().encode("<html><script>alert(1)</script>");

const base = { actorId: "p", processorId: "p", createdBy: "c", status: "DIPROSES" as const, existingCount: 0, limits: DEFAULT_LIMITS };

describe("sniffFileType", () => {
  it("detects JPG, PNG and PDF by magic bytes", () => {
    expect(sniffFileType(JPG)).toBe("image/jpeg");
    expect(sniffFileType(PNG)).toBe("image/png");
    expect(sniffFileType(PDF)).toBe("application/pdf");
  });
  it("rejects other content and truncated headers", () => {
    expect(sniffFileType(HTML)).toBeNull();
    expect(sniffFileType(new Uint8Array([0x89, 0x50]))).toBeNull();
    expect(sniffFileType(new Uint8Array())).toBeNull();
  });
});

describe("checkUpload", () => {
  it("accepts a valid file from the processor while DIPROSES or REVISI", () => {
    expect(checkUpload({ ...base, bytes: PNG })).toEqual({ ok: true, type: "image/png" });
    expect(checkUpload({ ...base, status: "REVISI", bytes: PDF })).toEqual({ ok: true, type: "application/pdf" });
  });
  it("rejects non-processors with 403", () => {
    expect(checkUpload({ ...base, actorId: "x", bytes: PNG })).toMatchObject({ ok: false, status: 403 });
  });
  it.each(["LEAD", "BOOKED", "TERVERIFIKASI", "BATAL"] as const)("rejects status %s with 409", (status) => {
    expect(checkUpload({ ...base, status, bytes: PNG })).toMatchObject({ ok: false, status: 409 });
  });
  it("rejects a file renamed to .jpg whose content is not an image", () => {
    expect(checkUpload({ ...base, bytes: HTML })).toMatchObject({ ok: false, code: "FILE_TYPE" });
  });
  it("rejects files over 5 MB and empty files", () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    expect(checkUpload({ ...base, bytes: big })).toMatchObject({ ok: false, code: "FILE_TOO_LARGE" });
    expect(checkUpload({ ...base, bytes: new Uint8Array() })).toMatchObject({ ok: false, code: "EMPTY_FILE" });
  });
  it("accepts exactly 5 MB", () => {
    const max = new Uint8Array(5 * 1024 * 1024);
    max.set(PNG);
    expect(checkUpload({ ...base, bytes: max }).ok).toBe(true);
  });
  it("rejects a 4th file", () => {
    expect(checkUpload({ ...base, existingCount: 3, bytes: PNG })).toMatchObject({ ok: false, code: "TOO_MANY_FILES" });
  });
  it("respects allowed types from config", () => {
    const limits = { ...DEFAULT_LIMITS, allowedTypes: ["application/pdf" as const] };
    expect(checkUpload({ ...base, limits, bytes: PNG })).toMatchObject({ ok: false, code: "FILE_TYPE" });
  });
});

describe("checkEdit", () => {
  it("only lets the processor edit in DIPROSES or REVISI", () => {
    expect(checkEdit({ actorId: "p", processorId: "p", createdBy: "c", status: "DIPROSES" }).ok).toBe(true);
    expect(checkEdit({ actorId: "v", processorId: "p", createdBy: "c", status: "REVISI" })).toMatchObject({ status: 403 });
    expect(checkEdit({ actorId: "p", processorId: "p", createdBy: "c", status: "BOOKED" })).toMatchObject({ status: 409 });
  });
  it("lets the lead's recorder edit while LEAD, and only then", () => {
    expect(checkEdit({ actorId: "c", processorId: "p", createdBy: "c", status: "LEAD" }).ok).toBe(true);
    expect(checkEdit({ actorId: "p", processorId: "p", createdBy: "c", status: "LEAD" })).toMatchObject({ status: 409 });
    expect(checkEdit({ actorId: "x", processorId: "p", createdBy: "c", status: "LEAD" })).toMatchObject({ status: 403 });
    expect(checkEdit({ actorId: "c", processorId: "p", createdBy: "c", status: "DIPROSES" })).toMatchObject({ status: 403 });
  });
});

describe("safeDisplayName", () => {
  it("strips paths and forces the extension of the detected type", () => {
    expect(safeDisplayName("../../etc/passwd", "image/png")).toBe("passwd.png");
    expect(safeDisplayName('C:\\x\\bukti "1".exe', "application/pdf")).toBe("bukti 1.pdf");
    expect(safeDisplayName("", "image/jpeg")).toBe("lampiran.jpg");
  });
});

describe("limitsFromConfig", () => {
  it("reads app_config values and never exceeds 5 MB", () => {
    expect(
      limitsFromConfig({
        upload_max_bytes: 10 * 1024 * 1024,
        upload_max_files_per_referral: 2,
        upload_allowed_mime_types: ["image/png", "text/html"],
      }),
    ).toEqual({ maxBytes: 5 * 1024 * 1024, maxFiles: 2, allowedTypes: ["image/png"] });
    expect(limitsFromConfig({})).toEqual(DEFAULT_LIMITS);
  });
});
