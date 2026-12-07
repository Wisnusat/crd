"use client";

import { useState } from "react";
import { ROLE_TUTORIALS } from "./demo-accounts";

export function HelpButton() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(ROLE_TUTORIALS[0].role);
  const tutorial = ROLE_TUTORIALS.find((t) => t.role === active) ?? ROLE_TUTORIALS[0];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100"
        aria-haspopup="dialog"
      >
        ? Bantuan
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-5 text-neutral-900 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h2 id="help-title" className="text-lg font-semibold">
                Panduan per peran
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="text-xl leading-none">
                ×
              </button>
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              Menu yang tampil setelah masuk mengikuti peran akun Anda.
            </p>
            <div role="tablist" className="mt-4 flex flex-wrap gap-1">
              {ROLE_TUTORIALS.map((t) => (
                <button
                  key={t.role}
                  type="button"
                  role="tab"
                  aria-selected={t.role === active}
                  onClick={() => setActive(t.role)}
                  className={`rounded-md border px-2 py-1 text-xs ${
                    t.role === active
                      ? "border-neutral-900 bg-neutral-900 text-white"
                      : "border-neutral-300 hover:bg-neutral-100"
                  }`}
                >
                  {t.title.split(" (")[0]}
                </button>
              ))}
            </div>
            <h3 className="mt-4 font-medium">{tutorial.title}</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              {tutorial.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
