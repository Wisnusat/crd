/** Bank logo, served from public/brand (no external request). Full-colour version: navy text + gold. */
export const BANK_LOGO = { src: "/brand/mandiri.svg", alt: "Bank Mandiri", width: 96, height: 28 } as const;

/**
 * Bank logo + CRD wordmark. The logo file is the full-colour version, so on
 * dark (navy) surfaces it sits on a white plate instead of being recoloured
 * (brand rules usually forbid recolouring a logo).
 */
export function BrandMark({
  tone = "dark",
  showBranch = true,
}: {
  tone?: "dark" | "light";
  showBranch?: boolean;
}) {
  const onDark = tone === "dark";
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className={`inline-flex shrink-0 items-center ${onDark ? "rounded-md bg-white px-2.5 py-1.5" : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BANK_LOGO.src}
            alt={BANK_LOGO.alt}
            width={BANK_LOGO.width}
            height={BANK_LOGO.height}
            className="h-6 w-auto"
          />
        </span>
        {/* <span aria-hidden="true" className={`h-6 w-px ${onDark ? "bg-white/25" : "bg-line-strong"}`} /> */}
        {/* <span className={`text-lg font-semibold tracking-wide ${onDark ? "text-white" : "text-brand-900"}`}>CRD</span> */}
      </div>
      {showBranch && (
        <p className={`mt-2 text-[11px] font-medium tracking-wider uppercase ${onDark ? "text-brand-100" : "text-muted"}`}>
          Cikini Referral Dashboard
        </p>
      )}
    </div>
  );
}
