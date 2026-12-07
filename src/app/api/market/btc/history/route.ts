import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

type BinanceKline = [
  number, // 0: Open time (ms)
  string, // 1: Open
  string, // 2: High
  string, // 3: Low
  string, // 4: Close
  string, // 5: Volume
  number  // 6: Close time (ms)
];

let cachedCsvPoints: Array<[number, number]> | null = null;

function loadCoinMarketCapCsv(): Array<[number, number]> {
  if (cachedCsvPoints) return cachedCsvPoints;

  const csvPath = path.join(
    process.cwd(),
    "src",
    "data",
    "btc_coinmarketcap_history.csv"
  );
  const raw = fs.readFileSync(csvPath, "utf8");
  const lines = raw.split(/\r?\n/);

  const points: Array<[number, number]> = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const parts = line.split(";");
    if (parts.length < 2) continue;

    const tsRaw = parts[0].replace(/^"|"$/g, "").trim();
    const price = Number(parts[1].trim());
    if (!tsRaw || !Number.isFinite(price) || price <= 0) continue;

    const iso = tsRaw.includes("T") ? tsRaw : `${tsRaw.replace(" ", "T")}Z`;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) continue;

    const rounded = price < 1 ? Number(price.toFixed(6)) : Number(price.toFixed(2));
    points.push([Math.floor(ms / 1000), rounded]);
  }

  points.sort((a, b) => a[0] - b[0]);
  cachedCsvPoints = points;
  return points;
}

async function fetchBinanceKlines(
  interval: string,
  limit: number,
  revalidateSec: number
): Promise<Array<[number, number]>> {
  const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`;
  const res = await fetch(url, {
    next: { revalidate: revalidateSec },
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];
  const klines = (await res.json()) as BinanceKline[];
  if (!Array.isArray(klines)) return [];
  const out: Array<[number, number]> = [];
  for (const k of klines) {
    const tsSec = Math.floor(Number(k[0]) / 1000);
    const close = Number(k[4]);
    if (Number.isFinite(tsSec) && Number.isFinite(close) && close > 0) {
      out.push([tsSec, Number(close.toFixed(2))]);
    }
  }
  return out;
}

async function fetchFutureDailyAfter(afterSec: number): Promise<Array<[number, number]>> {
  const nowMs = Date.now();
  const startMs = (afterSec + 1) * 1000;
  if (startMs >= nowMs - 3600 * 1000) return [];

  try {
    const out: Array<[number, number]> = [];
    const DAY_MS = 86400 * 1000;
    for (let t = startMs; t < nowMs; t += 1000 * DAY_MS) {
      const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&startTime=${t}&limit=1000`;
      const res = await fetch(url, {
        next: { revalidate: 900 },
        headers: { Accept: "application/json" },
      });
      if (!res.ok) break;
      const klines = (await res.json()) as BinanceKline[];
      if (!Array.isArray(klines) || klines.length === 0) break;
      for (const k of klines) {
        const tsSec = Math.floor(Number(k[0]) / 1000);
        const close = Number(k[4]);
        if (tsSec > afterSec && Number.isFinite(close) && close > 0) {
          out.push([tsSec, Number(close.toFixed(2))]);
        }
      }
      if (klines.length < 1000) break;
    }
    return out;
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  try {
    const range = (req.nextUrl.searchParams.get("range") || "all").toLowerCase();

    if (range === "24h") {
      const points = await fetchBinanceKlines("15m", 96, 60);
      return NextResponse.json(
        { range: "24h", source: "Binance Spot 15m", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } }
      );
    }

    if (range === "1w") {
      const points = await fetchBinanceKlines("2h", 84, 300);
      return NextResponse.json(
        { range: "1w", source: "Binance Spot 2h", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
      );
    }

    if (range === "1m") {
      const points = await fetchBinanceKlines("6h", 120, 600);
      return NextResponse.json(
        { range: "1m", source: "Binance Spot 6h", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200" } }
      );
    }

    if (range === "1y") {
      const points = await fetchBinanceKlines("1d", 365, 900);
      return NextResponse.json(
        { range: "1y", source: "Binance Spot 1d", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } }
      );
    }

    // Default: "all" -> Permanent CoinMarketCap CSV (2010-07-13 -> 2026-12-04) + permanent future daily continuation
    const basePoints = loadCoinMarketCapCsv();
    const lastCsvTs = basePoints.length > 0 ? basePoints[basePoints.length - 1][0] : 0;
    const futurePoints = await fetchFutureDailyAfter(lastCsvTs);
    const combined = futurePoints.length > 0 ? [...basePoints, ...futurePoints] : basePoints;

    return NextResponse.json(
      {
        range: "all",
        source: "Historical Market Archive + Live Continuation",
        count: combined.length,
        points: combined,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to load BTC chart history" },
      { status: 500 }
    );
  }
}
