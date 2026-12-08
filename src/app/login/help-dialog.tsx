"use client";

import { useState } from "react";
import { CircleHelp, X } from "lucide-react";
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
        className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 py-1.5 text-sm font-medium text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
        aria-haspopup="dialog"
      >
        <CircleHelp aria-hidden="true" className="size-4" />
        Bantuan
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-5 text-ink shadow-overlay"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h2 id="help-title" className="text-lg font-semibold">
                Panduan per peran
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup"
                className="-mt-1 -mr-2 flex size-10 items-center justify-center rounded-md text-muted hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <p className="mt-1 text-sm text-muted">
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
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                    t.role === active
                      ? "border-brand-800 bg-brand-800 text-white"
                      : "border-line-strong text-ink hover:border-brand-700 hover:text-brand-800"
                  }`}
                >
                  {t.title.split(" (")[0]}
                </button>
              ))}
            </div>
            <h3 className="mt-4 font-medium">{tutorial.title}</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm marker:font-mono marker:text-muted">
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
