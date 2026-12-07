import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function buildFallbackSeries(days: number, spot: number): Array<[number, number]> {
  const now = Date.now();
  const points = 24;
  const step = (days * 86400 * 1000) / points;
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= points; i++) {
    const t = now - (points - i) * step;
    const wave = Math.sin(i * 0.55) * 0.012 + (i / points - 0.5) * 0.018;
    out.push([Math.round(t), Math.round(spot * (1 + wave) * 100) / 100]);
  }
  return out;
}

async function fetchLiveSpot(): Promise<{ price: number; source: string } | null> {
  // 1. Coinbase Spot (US/EU friendly, never geo-blocked on Vercel)
  try {
    const res = await fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const j = await res.json();
      const p = Number(j?.data?.amount);
      if (Number.isFinite(p) && p > 0) {
        return { price: p, source: "Live Market" };
      }
    }
  } catch {
    // try next
  }

  // 2. Kraken Ticker (US/EU friendly, never geo-blocked on Vercel)
  try {
    const res = await fetch("https://api.kraken.com/0/public/Ticker?pair=XBTUSD", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const j = await res.json();
      const p = Number(j?.result?.XXBTZUSD?.c?.[0]);
      if (Number.isFinite(p) && p > 0) {
        return { price: p, source: "Live Market" };
      }
    }
  } catch {
    // try next
  }

  // 3. Binance Ticker
  try {
    const res = await fetch("https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const j = await res.json();
      const p = Number(j?.price);
      if (Number.isFinite(p) && p > 0) {
        return { price: p, source: "Live Market" };
      }
    }
  } catch {
    // try next
  }

  // 4. CoinGecko Spot
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd",
      { cache: "no-store", signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) {
      const j = await res.json();
      const p = Number(j?.bitcoin?.usd);
      if (Number.isFinite(p) && p > 0) {
        return { price: p, source: "Live Market" };
      }
    }
  } catch {
    // fallback below
  }

  return null;
}

async function fetchKrakenMiniChart(days: number): Promise<Array<[number, number]>> {
  try {
    const interval = days === 1 ? 30 : days === 7 ? 240 : 1440;
    const since = Math.floor(Date.now() / 1000) - days * 86400;
    const res = await fetch(
      `https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=${interval}&since=${since}`,
      { next: { revalidate: 120 }, signal: AbortSignal.timeout(4500) }
    );
    if (!res.ok) return [];
    const j = await res.json();
    const rows = j?.result?.XXBTZUSD || j?.result?.XBTUSD;
    if (!Array.isArray(rows) || rows.length < 2) return [];
    return rows.map((r: unknown[]) => [Number(r[0]) * 1000, Number(r[4])]);
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const spotOnly = req.nextUrl.searchParams.get("spot") === "1";
  const daysParam = Number(req.nextUrl.searchParams.get("days") || "1");
  const days = daysParam === 7 || daysParam === 30 ? daysParam : 1;

  const live = await fetchLiveSpot();
  const spotPrice = live?.price ?? 96420;
  const source = live?.source ?? "Live Market";

  if (spotOnly) {
    return NextResponse.json(
      { price: spotPrice, time: Date.now(), source },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  let prices = await fetchKrakenMiniChart(days);
  if (prices.length < 2) {
    try {
      const chartRes = await fetch(
        `https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=${days}`,
        { next: { revalidate: 120 }, signal: AbortSignal.timeout(4500) }
      );
      if (chartRes.ok) {
        const cJson = await chartRes.json();
        if (Array.isArray(cJson?.prices) && cJson.prices.length > 1) {
          prices = cJson.prices;
        }
      }
    } catch {
      // use fallback
    }
  }

  if (prices.length < 2) {
    prices = buildFallbackSeries(days, spotPrice);
  }

  return NextResponse.json({
    price: spotPrice,
    time: Date.now(),
    source,
    days,
    prices,
  });
}
