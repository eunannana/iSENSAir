"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import styles from "./UserManual.module.css";

const UserManualFlipbook = dynamic(() => import("./UserManualFlipbook"), {
  ssr: false,
  loading: () => <p className="p-5 text-sm text-gray-600">Preparing interactive flipbook…</p>,
});

const manualPdf = "/docs/iSENS-Air-User-Manual-v2.pdf?v=6";

export default function UserManual() {
  const [mode, setMode] = useState<"flipbook" | "pdf">("flipbook");

  return (
    <section className={`station-panel ${styles.manual}`}>
        <header className={styles.toolbar}>
          <h1>iSENS-Air User Manual</h1>
          <div role="group" aria-label="Manual format" className="flex flex-wrap gap-2">
            {(["flipbook", "pdf"] as const).map((format) => (
              <button
                key={format}
                type="button"
                aria-pressed={mode === format}
                onClick={() => setMode(format)}
                className={mode === format ? "river-action rounded-lg px-3 py-2 text-sm font-semibold" : "workspace-secondary"}
              >
                {format === "flipbook" ? "Flipbook View" : "PDF Preview"}
              </button>
            ))}
          </div>
          <a href={manualPdf} download className="workspace-secondary inline-flex items-center">Download PDF</a>
        </header>

        <div className={styles.viewer}>
        {mode === "flipbook" ? (
          <UserManualFlipbook totalPages={12} />
        ) : (
          <iframe src={`${manualPdf}#view=Fit`} title="iSENS-Air User Manual PDF" className={styles.pdf} />
        )}
        </div>
    </section>
  );
}
