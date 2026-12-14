"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="no-print rounded-xl bg-brasa px-4 py-2 font-semibold text-crema">
      Imprimir / PDF
    </button>
  );
}
