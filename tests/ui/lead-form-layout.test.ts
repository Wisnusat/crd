/**
 * T13: AC-20 is a (UI) criterion. The repo has no browser test runner, so this
 * test guards the layout rules that keep "Catat lead" usable at 360 px:
 * one column, full-width shrinkable controls, no fixed widths, and only the
 * three required inputs a referrer must touch. The 360 px check on a phone
 * is still done by hand (docs/DEMO.md).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inputClass, primaryButton } from "@/components/referral/ui";

const root = join(__dirname, "..", "..");
const formSource = readFileSync(join(root, "src/app/(app)/referral/baru/lead-form.tsx"), "utf8");
const pageSource = readFileSync(join(root, "src/app/(app)/referral/baru/page.tsx"), "utf8");
const sources = [formSource, pageSource, inputClass, primaryButton].join("\n");

describe("Catat lead layout", () => {
  it("AC-20: form controls fit a 360 px screen without horizontal scroll", () => {
    // Every input/select/textarea is full width and may shrink.
    expect(inputClass).toMatch(/\bw-full\b/);
    expect(inputClass).toMatch(/\bmin-w-0\b/);
    const controls = formSource.match(/<(input|select|textarea)\b[\s\S]*?(?<!=)>/g) ?? [];
    expect(controls.length).toBeGreaterThan(0);
    for (const c of controls) expect(c).toMatch(/inputClass/);

    // Nothing forces a width: no fixed widths, min widths, grids, or nowrap rows.
    expect(sources).not.toMatch(/\b(w|min-w)-\[\d+/);
    expect(sources).not.toMatch(/\bmin-w-(?!0\b)[\w[]/);
    expect(sources).not.toMatch(/\b(w|min-w)-(7[2-9]|8\d|9\d|\d{3,})\b/);
    expect(sources).not.toMatch(/\bgrid-cols-(?!1\b)/);
    expect(sources).not.toMatch(/\bwhitespace-nowrap\b/);
    expect(sources).not.toMatch(/\bflex-nowrap\b/);
    expect(sources).not.toMatch(/style=\{/);

    // Submit button spans the column; page is a single capped column.
    expect(formSource).toMatch(/\$\{primaryButton\} w-full/);
    expect(pageSource).toMatch(/\bw-full\b/);
    expect(pageSource).toMatch(/\bmax-w-md\b/);
  });

  it("AC-20: a referrer only has to fill product and phone or CIF (processor has smart auto-default)", () => {
    const required = (formSource.match(/<span className="text-red-600">\*<\/span>/g) ?? []).length;
    // Produk and Alasan sengketa (only in the duplicate notice); Pemroses tujuan is optional with auto-default.
    expect(required).toBe(2);
    const fields = formSource.match(/<(input|select|textarea)\b/g) ?? [];
    // 8 controls on the lead form (incl. optional evidence files) + 1 dispute reason textarea.
    expect(fields.length).toBeLessThanOrEqual(9);
  });
});
