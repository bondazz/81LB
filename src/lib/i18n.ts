export const SUPPORTED_LANGS = ["en", "az", "ru"] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

export function normalizeLang(raw?: string | null): Lang {
  const v = (raw || "").toLowerCase().trim();
  if (v === "az") return "az";
  if (v === "ru") return "ru";
  return "en";
}
