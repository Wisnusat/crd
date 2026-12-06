import { describe, expect, it } from "vitest";
import {
  customerKey,
  findDuplicate,
  isPossibleDuplicateAtBooking,
  normalizePhone,
  type ExistingReferral,
} from "@/domain/referral";

describe("normalizePhone", () => {
  it.each([
    ["+62 812-0000-1111", "081200001111"],
    ["62812.0000.1111", "081200001111"],
    ["0812 0000 1111", "081200001111"],
    ["081200001111", "081200001111"],
  ])("%s -> %s", (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });

  it("returns null for empty input", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(" - ")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });
});

describe("customerKey", () => {
  it("uses CIF when filled", () => {
    expect(customerKey({ cif: " 99912345 ", phone: "080011112222" })).toBe("99912345");
  });
  it("falls back to normalized phone", () => {
    expect(customerKey({ cif: "  ", phone: "+62 800-1111-2222" })).toBe("080011112222");
  });
  it("is null without CIF and phone", () => {
    expect(customerKey({})).toBeNull();
  });
});

describe("findDuplicate", () => {
  const rows: ExistingReferral[] = [
    { id: "a", customerKey: "081200001111", productId: "tab", status: "LEAD" },
    { id: "b", customerKey: "080099990000", productId: "tab", status: "BATAL" },
    { id: "c", customerKey: "081200001111", productId: "giro", status: "TERVERIFIKASI" },
  ];

  it("AC-05: same normalized phone and product is a duplicate", () => {
    const key = customerKey({ phone: "081200001111" })!;
    expect(customerKey({ phone: "+62 812-0000-1111" })).toBe(key);
    expect(findDuplicate(key, "tab", rows)?.id).toBe("a");
  });

  it("AC-06: a BATAL referral does not block a new one", () => {
    expect(findDuplicate("080099990000", "tab", rows)).toBeNull();
  });

  it("different product is not a duplicate", () => {
    expect(findDuplicate("081200001111", "deposito", rows)).toBeNull();
  });

  it("any non-BATAL status blocks", () => {
    expect(findDuplicate("081200001111", "giro", rows)?.id).toBe("c");
  });

  it("ignores the referral itself", () => {
    expect(findDuplicate("081200001111", "tab", rows, "a")).toBeNull();
  });
});

describe("isPossibleDuplicateAtBooking", () => {
  const rows: ExistingReferral[] = [
    { id: "x", customerKey: "CIF777", productId: "tab", status: "BOOKED" },
    { id: "y", customerKey: "CIF888", productId: "tab", status: "BATAL" },
  ];
  const ref = { id: "self", productId: "tab", cifBefore: null };

  it("flags when a newly filled CIF matches another active referral", () => {
    expect(isPossibleDuplicateAtBooking(ref, "CIF777", rows)).toBe(true);
  });
  it("does not flag on no match, BATAL match, or empty CIF", () => {
    expect(isPossibleDuplicateAtBooking(ref, "CIF999", rows)).toBe(false);
    expect(isPossibleDuplicateAtBooking(ref, "CIF888", rows)).toBe(false);
    expect(isPossibleDuplicateAtBooking(ref, "", rows)).toBe(false);
  });
  it("does not flag when the CIF was already set at T1 (checked by dedupe then)", () => {
    expect(isPossibleDuplicateAtBooking({ ...ref, cifBefore: "CIF777" }, "CIF777", rows)).toBe(false);
  });
});
