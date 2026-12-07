import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

type BinanceKline = [number, string, string, string, string, string, number];

let cachedCsvPoints: Array<[number, number]> | null = null;

function loadHistoricalCsv(): Array<[number, number]> {
  if (cachedCsvPoints) return cachedCsvPoints;

  const candidates = [
    path.join(process.cwd(), "src", "data", "btc_coinmarketcap_history.csv"),
    path.join(process.cwd(), "public", "data", "btc_history.csv"),
  ];

  let raw = "";
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      raw = fs.readFileSync(p, "utf8");
      break;
    }
  }
  if (!raw) return [];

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

/**
 * Kraken OHLC API — US/EU friendly, never geo-blocked on Vercel serverless!
 * intervalMinutes: 15, 60, 240, 1440
 */
async function fetchKrakenOhlc(
  intervalMinutes: number,
  sinceSec: number,
  maxPoints: number
): Promise<Array<[number, number]>> {
  try {
    const url = `https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=${intervalMinutes}&since=${sinceSec}`;
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(5500),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    const j = await res.json();
    const rows = j?.result?.XXBTZUSD || j?.result?.XBTUSD;
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const out: Array<[number, number]> = [];
    for (const r of rows) {
      const tsSec = Math.floor(Number(r[0]));
      const close = Number(r[4]);
      if (Number.isFinite(tsSec) && Number.isFinite(close) && close > 0) {
        out.push([tsSec, Number(close.toFixed(2))]);
      }
    }
    return out.length > maxPoints ? out.slice(-maxPoints) : out;
  } catch {
    return [];
  }
}

/**
 * Coinbase Exchange Candles — US-based, rock-solid fallback on Vercel!
 * granularity: 900 (15m), 3600 (1h), 21600 (6h), 86400 (1d)
 */
async function fetchCoinbaseCandles(
  granularitySec: number,
  maxPoints: number
): Promise<Array<[number, number]>> {
  try {
    const endSec = Math.floor(Date.now() / 1000);
    const startSec = endSec - granularitySec * Math.min(maxPoints, 300);
    const url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${granularitySec}&start=${startSec}&end=${endSec}`;
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(5500),
      headers: {
        Accept: "application/json",
        "User-Agent": "81LB-Vault/1.0",
      },
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return [];
    // Coinbase format: [time, low, high, open, close, volume], newest first
    const out: Array<[number, number]> = [];
    for (const r of rows) {
      const tsSec = Math.floor(Number(r[0]));
      const close = Number(r[4]);
      if (Number.isFinite(tsSec) && Number.isFinite(close) && close > 0) {
        out.push([tsSec, Number(close.toFixed(2))]);
      }
    }
    out.sort((a, b) => a[0] - b[0]);
    return out;
  } catch {
    return [];
  }
}

async function fetchBinanceKlines(
  interval: string,
  limit: number
): Promise<Array<[number, number]>> {
  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`;
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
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
  } catch {
    return [];
  }
}

async function fetchFutureDailyAfter(afterSec: number): Promise<Array<[number, number]>> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (afterSec >= nowSec - 3600) return [];

  // Primary: Kraken 1d OHLC (never geo-blocked on Vercel)
  const kraken = await fetchKrakenOhlc(1440, afterSec + 1, 720);
  const filteredKraken = kraken.filter((p) => p[0] > afterSec);
  if (filteredKraken.length > 0) return filteredKraken;

  // Secondary: Coinbase 1d candles
  const cb = await fetchCoinbaseCandles(86400, 300);
  const filteredCb = cb.filter((p) => p[0] > afterSec);
  if (filteredCb.length > 0) return filteredCb;

  return [];
}

export async function GET(req: NextRequest) {
  try {
    const range = (req.nextUrl.searchParams.get("range") || "all").toLowerCase();
    const nowSec = Math.floor(Date.now() / 1000);

    if (range === "24h") {
      let points = await fetchKrakenOhlc(15, nowSec - 86400, 96);
      if (points.length < 2) points = await fetchCoinbaseCandles(900, 96);
      if (points.length < 2) points = await fetchBinanceKlines("15m", 96);
      return NextResponse.json(
        { range: "24h", source: "Live Spot 15m", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } }
      );
    }

    if (range === "1w") {
      let points = await fetchKrakenOhlc(60, nowSec - 7 * 86400, 168);
      if (points.length < 2) points = await fetchCoinbaseCandles(3600, 168);
      if (points.length < 2) points = await fetchBinanceKlines("2h", 84);
      return NextResponse.json(
        { range: "1w", source: "Live Spot 1h", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
      );
    }

    if (range === "1m") {
      let points = await fetchKrakenOhlc(240, nowSec - 30 * 86400, 180);
      if (points.length < 2) points = await fetchCoinbaseCandles(21600, 120);
      if (points.length < 2) points = await fetchBinanceKlines("6h", 120);
      return NextResponse.json(
        { range: "1m", source: "Live Spot 4h", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200" } }
      );
    }

    if (range === "1y") {
      let points = await fetchKrakenOhlc(1440, nowSec - 365 * 86400, 365);
      if (points.length < 2) points = await fetchCoinbaseCandles(86400, 300);
      if (points.length < 2) points = await fetchBinanceKlines("1d", 365);
      return NextResponse.json(
        { range: "1y", source: "Live Spot 1d", count: points.length, points },
        { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } }
      );
    }

    // Default: "all" -> Permanent historical archive + live daily continuation
    const basePoints = loadHistoricalCsv();
    if (basePoints.length > 0) {
      const lastCsvTs = basePoints[basePoints.length - 1][0];
      const futurePoints = await fetchFutureDailyAfter(lastCsvTs);
      const combined = futurePoints.length > 0 ? [...basePoints, ...futurePoints] : basePoints;

      return NextResponse.json(
        {
          range: "all",
          source: "Historical Market Archive + Live Continuation",
          count: combined.length,
          points: combined,
        },
        { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } }
      );
    }

    // Ultra-safe fallback if CSV ever unavailable
    const krakenFallback = await fetchKrakenOhlc(1440, nowSec - 720 * 86400, 720);
    return NextResponse.json(
      {
        range: "all",
        source: "Live Daily Market Feed",
        count: krakenFallback.length,
        points: krakenFallback,
      },
      { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Unable to load historical BTC feed",
        points: [],
      },
      { status: 500 }
    );
  }
}
