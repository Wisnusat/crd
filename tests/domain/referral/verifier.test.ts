import { describe, expect, it } from "vitest";
import { isEligibleVerifier, resolveVerifier, type VerifierRoutingConfig } from "@/domain/referral";

const config: VerifierRoutingConfig = {
  routing: new Map([
    ["CSR", "BOS"], ["CSA", "BOS"], ["TELLER", "BOS"],
    ["BFTS", "BFTM"], ["PLA", "BFTM"], ["BFTM", "BFTM"],
  ]),
  fallbacks: ["BM", "BOS", "BFTM"],
};
const people = [
  { id: "bm", positionCode: "BM" },
  { id: "bos", positionCode: "BOS" },
  { id: "bftm", positionCode: "BFTM" },
  { id: "csr1", positionCode: "CSR" },
  { id: "bfts", positionCode: "BFTS" },
];

describe("resolveVerifier", () => {
  it("AC-09: CSR processor routes to BOS", () => {
    expect(resolveVerifier({ referrerId: "sec1", processorId: "csr1", processorPositionCode: "CSR" }, people, config)?.id).toBe("bos");
  });

  it("BFTS processor routes to BFTM", () => {
    expect(resolveVerifier({ referrerId: "sec1", processorId: "bfts", processorPositionCode: "BFTS" }, people, config)?.id).toBe("bftm");
  });

  it("AC-10: BOS as referrer with CSR processor falls back to Branch Manager", () => {
    expect(resolveVerifier({ referrerId: "bos", processorId: "csr1", processorPositionCode: "CSR" }, people, config)?.id).toBe("bm");
  });

  it("BFTM processing own route falls back to BM", () => {
    expect(resolveVerifier({ referrerId: "sec1", processorId: "bftm", processorPositionCode: "BFTM" }, people, config)?.id).toBe("bm");
  });

  it("skips BM when BM is the referrer", () => {
    expect(resolveVerifier({ referrerId: "bm", processorId: "bftm", processorPositionCode: "BFTM" }, people, config)?.id).toBe("bos");
  });

  it("returns null when nobody is eligible", () => {
    expect(resolveVerifier({ referrerId: "bm", processorId: "bos", processorPositionCode: "CSR" }, people.filter((p) => p.id !== "bftm"), config)).toBeNull();
  });

  it("never returns the referrer or the processor", () => {
    for (const r of people) for (const p of people) {
      const v = resolveVerifier({ referrerId: r.id, processorId: p.id, processorPositionCode: p.positionCode }, people, config);
      if (v) expect(isEligibleVerifier(v.id, { referrerId: r.id, processorId: p.id })).toBe(true);
    }
  });
});
