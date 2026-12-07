/**
 * Computes today's dynamic Admin Portal slug in Asia/Baku timezone (UTC+4).
 * Format: "adminDDMMYY" (e.g. 07 Dec 2026 -> "admin071226", 08 Dec 2026 -> "admin081226").
 */
export function getBakuAdminSlug(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baku",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).formatToParts(now);

  const dd = parts.find((p) => p.type === "day")?.value ?? "01";
  const mm = parts.find((p) => p.type === "month")?.value ?? "01";
  const yy = parts.find((p) => p.type === "year")?.value ?? "26";
  return `admin${dd}${mm}${yy}`;
}

export function isTodayBakuAdminSlug(segment: string, now: Date = new Date()): boolean {
  return segment.trim().toLowerCase() === getBakuAdminSlug(now);
}
