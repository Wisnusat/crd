/**
 * Verifier routing (TECH_SPEC "Penentuan verifikator").
 * Routing and fallback order come from config tables (verifier_routing,
 * verifier_fallbacks); this function only applies them.
 */

export interface VerifierCandidate {
  id: string;
  positionCode: string;
}

export interface VerifierRoutingConfig {
  /** processor position code -> default verifier position code */
  routing: ReadonlyMap<string, string>;
  /** Fallback position codes, highest priority first (BM, BOS, BFTM). */
  fallbacks: readonly string[];
}

/**
 * Picks the first candidate who is neither the referrer nor the processor,
 * trying the default verifier position first, then the fallbacks in order.
 * `candidates` must contain only active users. Returns null if nobody qualifies.
 */
export function resolveVerifier(
  parties: { referrerId: string; processorId: string; processorPositionCode: string },
  candidates: readonly VerifierCandidate[],
  config: VerifierRoutingConfig,
): VerifierCandidate | null {
  const preferred = config.routing.get(parties.processorPositionCode);
  const order = preferred ? [preferred, ...config.fallbacks.filter((p) => p !== preferred)] : config.fallbacks;
  for (const position of order) {
    const pick = candidates.find(
      (c) => c.positionCode === position && isEligibleVerifier(c.id, parties),
    );
    if (pick) return pick;
  }
  return null;
}

/** A verifier may never be the referrer or the processor of the referral. */
export function isEligibleVerifier(
  verifierId: string,
  parties: { referrerId: string; processorId: string },
): boolean {
  return verifierId !== parties.referrerId && verifierId !== parties.processorId;
}
