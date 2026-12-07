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
  // Primary: Binance real-time ticker (sub-second live price, no strict rate limit)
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
    // fallback to CoinGecko
  }

  // Secondary: CoinGecko spot
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_last_updated_at=true",
      { cache: "no-store", signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) {
      const j = await res.json();
      const p = Number(j?.bitcoin?.usd);
      if (Number.isFinite(p) && p > 0) {
        return { price: p, source: "CoinGecko" };
      }
    }
  } catch {
    // fallback below
  }

  return null;
}

export async function GET(req: NextRequest) {
  const spotOnly = req.nextUrl.searchParams.get("spot") === "1";
  const daysParam = Number(req.nextUrl.searchParams.get("days") || "1");
  const days = daysParam === 7 || daysParam === 30 ? daysParam : 1;

  const live = await fetchLiveSpot();
  const spotPrice = live?.price ?? 96420;
  const source = live?.source ?? "Market Feed";

  if (spotOnly) {
    return NextResponse.json(
      { price: spotPrice, time: Date.now(), source },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  let prices: Array<[number, number]> = [];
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
    // use fallback series anchored to live spot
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
