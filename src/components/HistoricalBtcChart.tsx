"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { GlassFold } from "@/components/ui/glass-fold";
import { BitcoinWordmarkInline, Logo81LBInline } from "./BrandInline";

interface HistoricalBtcChartProps {
  liveSpotPrice: number | null;
  liveSpreadUsd: number;
  tickDir: "up" | "down" | "flat";
  lang: "en" | "az" | "ru";
}

type ChartRange = "24H" | "1W" | "1M" | "1Y" | "ALL";

interface ChartPoint {
  ts: number;
  market: number;
  internal: number;
  spread: number;
  isLive?: boolean;
}

function fmtUsdSmart(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n < 1) return `$${n.toFixed(2)}`;
  if (n < 100) {
    return `$${n.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function fmtAxisTick(n: number): string {
  if (n < 1) return `$${n.toFixed(2)}`;
  if (n < 1000) return `$${Math.round(n)}`;
  if (n < 100000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${Math.round(n / 1000)}k`;
}

function fmtTooltipDate(
  tsSec: number,
  lang: "en" | "az" | "ru",
  range: ChartRange,
  isLive?: boolean
): string {
  if (isLive) return lang === "az" ? "Canlı · İndi" : lang === "ru" ? "Онлайн · Сейчас" : "Live · Now";
  const d = new Date(tsSec * 1000);
  const monthsAz = [
    "Yan", "Fev", "Mar", "Apr", "May", "İyn",
    "İyl", "Avq", "Sen", "Okt", "Noy", "Dek",
  ];
  const monthsRu = [
    "Янв", "Фев", "Мар", "Апр", "Май", "Июн",
    "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек",
  ];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");

  if (range === "24H" || range === "1W" || range === "1M") {
    if (lang === "az") {
      return `${d.getUTCDate()} ${monthsAz[d.getUTCMonth()]} · ${hh}:${mm}`;
    }
    if (lang === "ru") {
      return `${d.getUTCDate()} ${monthsRu[d.getUTCMonth()]} · ${hh}:${mm}`;
    }
    const dayStr = d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    return `${dayStr} · ${hh}:${mm}`;
  }

  if (lang === "az") {
    return `${d.getUTCDate()} ${monthsAz[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  if (lang === "ru") {
    return `${d.getUTCDate()} ${monthsRu[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function fmtAxisDate(tsSec: number, lang: "en" | "az" | "ru", range: ChartRange): string {
  const d = new Date(tsSec * 1000);
  const monthsAz = [
    "Yan", "Fev", "Mar", "Apr", "May", "İyn",
    "İyl", "Avq", "Sen", "Okt", "Noy", "Dek",
  ];
  const monthsRu = [
    "Янв", "Фев", "Мар", "Апр", "Май", "Июн",
    "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек",
  ];
  if (range === "24H") {
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  }
  if (range === "1W" || range === "1M") {
    if (lang === "az") return `${d.getUTCDate()} ${monthsAz[d.getUTCMonth()]}`;
    if (lang === "ru") return `${d.getUTCDate()} ${monthsRu[d.getUTCMonth()]}`;
    return d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  }
  if (range === "1Y") {
    if (lang === "az") return `${monthsAz[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
    if (lang === "ru") return `${monthsRu[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
    return d.toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  }
  return String(d.getUTCFullYear());
}

function buildPolylinePath(coords: Array<[number, number]>): string {
  if (coords.length === 0) return "";
  let d = `M${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    d += ` L${coords[i][0].toFixed(1)} ${coords[i][1].toFixed(1)}`;
  }
  return d;
}

export function HistoricalBtcChart({
  liveSpotPrice,
  liveSpreadUsd,
  tickDir,
  lang,
}: HistoricalBtcChartProps) {
  const t = (en: string, az: string, ru?: string) =>
    lang === "az" ? az : lang === "ru" ? (ru ?? en) : en;
  const [range, setRange] = useState<ChartRange>("ALL");
  const [rawSeries, setRawSeries] = useState<Array<[number, number]>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cacheRef = useRef<Partial<Record<ChartRange, Array<[number, number]>>>>({});

  useEffect(() => {
    let active = true;
    const cached = cacheRef.current[range];
    if (cached && cached.length > 0) {
      setRawSeries(cached);
      setLoading(false);
      setLoadError(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    (async () => {
      try {
        const res = await fetch(`/api/market/btc/history?range=${range.toLowerCase()}`);
        if (!res.ok) throw new Error("history fetch failed");
        const json = (await res.json()) as { points?: Array<[number, number]> };
        if (active && Array.isArray(json.points) && json.points.length > 0) {
          cacheRef.current[range] = json.points;
          setRawSeries(json.points);
          setLoadError(false);
        } else if (active) {
          setLoadError(true);
        }
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [range]);

  const points: ChartPoint[] = useMemo(() => {
    if (rawSeries.length === 0) return [];
    const lastRaw = rawSeries[rawSeries.length - 1];
    const effectiveSpot = liveSpotPrice && liveSpotPrice > 0 ? liveSpotPrice : lastRaw[1];
    const liveRatio = liveSpreadUsd / Math.max(effectiveSpot, 1);
    const totalCount = rawSeries.length;

    const mapped: ChartPoint[] = rawSeries.map(([ts, market], idx) => {
      if (range === "ALL") {
        if (idx === 0) {
          // Exact +$0.03 spread on first historical point (13 Jul 2010)
          return {
            ts,
            market,
            spread: 0.03,
            internal: Number((market + 0.03).toFixed(2)),
          };
        }
        const firstPrice = rawSeries[0][1];
        const startRatio = 0.03 / Math.max(firstPrice, 0.01);
        const progress = idx / totalCount;
        const w = Math.pow(1 - progress, 2.6);
        const blendedRatio = startRatio * w + liveRatio * (1 - w);
        const spread = Number(Math.max(0.03, market * blendedRatio).toFixed(2));
        return {
          ts,
          market,
          spread,
          internal: Number((market + spread).toFixed(2)),
        };
      }

      // For 24H, 1W, 1M, 1Y: proportional live 81LB spread anchored to liveSpreadUsd
      const spread = Number(Math.max(1, market * liveRatio).toFixed(2));
      return {
        ts,
        market,
        spread,
        internal: Number((market + spread).toFixed(2)),
      };
    });

    // Always append the live real-time rightmost tick (never deleting any archived point)
    const nowSec = Math.floor(Date.now() / 1000);
    const liveTs =
      mapped.length > 0 ? Math.max(nowSec, mapped[mapped.length - 1].ts + 30) : nowSec;
    mapped.push({
      ts: liveTs,
      market: effectiveSpot,
      spread: liveSpreadUsd,
      internal: Number((effectiveSpot + liveSpreadUsd).toFixed(2)),
      isLive: true,
    });

    return mapped;
  }, [rawSeries, liveSpotPrice, liveSpreadUsd, range]);

  // SVG layout dimensions
  const W = 1080;
  const H = 390;
  const padL = 70;
  const padR = 26;
  const padT = 26;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const geometry = useMemo(() => {
    if (points.length === 0) return null;

    let minVal = Infinity;
    let maxVal = 0;
    for (const p of points) {
      if (p.market < minVal) minVal = p.market;
      if (p.internal > maxVal) maxVal = p.internal;
    }

    // Pure linear Y-axis scale across all timeframes (24H, 1W, 1M, 1Y, ALL)
    const span = Math.max(1, maxVal - minVal);
    const linMin = range === "ALL" ? 0 : Math.max(0, minVal - span * 0.08);
    const linMax = maxVal + span * 0.08;

    const toX = (i: number) =>
      padL + (points.length > 1 ? (i / (points.length - 1)) * plotW : plotW);
    const toY = (v: number) => {
      const frac = (v - linMin) / Math.max(1, linMax - linMin);
      return padT + (1 - frac) * plotH;
    };

    const marketCoords: Array<[number, number]> = points.map((p, i) => [toX(i), toY(p.market)]);
    const internalCoords: Array<[number, number]> = points.map((p, i) => [toX(i), toY(p.internal)]);

    const marketPath = buildPolylinePath(marketCoords);
    const internalPath = buildPolylinePath(internalCoords);

    const reversedMarket = [...marketCoords].reverse();
    const spreadAreaPath =
      internalPath +
      ` L${reversedMarket[0][0].toFixed(1)} ${reversedMarket[0][1].toFixed(1)}` +
      reversedMarket
        .slice(1)
        .map(([x, y]) => ` L${x.toFixed(1)} ${y.toFixed(1)}`)
        .join("") +
      " Z";

    const lastX = internalCoords[internalCoords.length - 1][0];
    const firstX = internalCoords[0][0];
    const baseY = padT + plotH;
    const internalFillPath = `${internalPath} L${lastX.toFixed(1)} ${baseY} L${firstX.toFixed(1)} ${baseY} Z`;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const v = linMin + (linMax - linMin) * f;
      return { v, y: toY(v), label: fmtAxisTick(v) };
    });

    const xLabelFracs = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1];
    const xTicks = Array.from(
      new Set(xLabelFracs.map((f) => Math.round(f * (points.length - 1))))
    ).map((idx) => ({
      x: toX(idx),
      label:
        idx === points.length - 1
          ? lang === "az"
            ? "İndi"
            : "Now"
          : fmtAxisDate(points[idx].ts, lang, range),
    }));

    return {
      toX,
      toY,
      marketPath,
      internalPath,
      spreadAreaPath,
      internalFillPath,
      yTicks,
      xTicks,
      lastCoord: internalCoords[internalCoords.length - 1],
    };
  }, [points, range, plotW, plotH, lang]);

  const activeIdx =
    points.length > 0
      ? hoverIdx !== null && hoverIdx < points.length
        ? hoverIdx
        : points.length - 1
      : 0;
  const activePoint = points[activeIdx] ?? null;

  const activeMarketCoord: [number, number] | null =
    geometry && activePoint ? [geometry.toX(activeIdx), geometry.toY(activePoint.market)] : null;
  const activeInternalCoord: [number, number] | null =
    geometry && activePoint ? [geometry.toX(activeIdx), geometry.toY(activePoint.internal)] : null;

  const spreadPct =
    activePoint && activePoint.market > 0
      ? (activePoint.spread / activePoint.market) * 100
      : 0;

  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(padL, Math.min(W - padR, relX));
    const frac = (clamped - padL) / plotW;
    const idx = Math.round(frac * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  const tooltipLeftPct = activeInternalCoord ? (activeInternalCoord[0] / W) * 100 : 50;
  const flipTooltipLeft = tooltipLeftPct > 64;

  return (
    <section
      className="sk-hist-fullbleed"
      aria-label={t(
        "Historical Real BTC vs 81LB Internal Quote",
        "Tarixi Real BTC və 81LB Daxili Qiymət Qrafiki"
      )}
    >
      {/* Full-Width Animated Obsidian & Silver GlassFold WebGL Backdrop */}
      <GlassFold
        color1="#2f333c"
        color2="#060709"
        color3="#dcdfe8"
        speed={0.32}
        scale={1.06}
        noise={0.11}
        className="sk-hist-bg"
      />
      <div className="sk-hist-vignette" aria-hidden="true" />

      {/* Top Organic Animated Blurred White Wave Transition */}
      <div className="sk-hist-wave sk-hist-wave-top" aria-hidden="true">
        <svg className="sk-wave-svg sk-wave-far" viewBox="0 0 1440 160" preserveAspectRatio="none">
          <path
            d="M0,0 L1440,0 L1440,86 C1260,138 1080,44 880,96 C680,148 490,46 290,94 C150,128 60,72 0,92 Z"
            fill="#ffffff"
          />
        </svg>
        <svg className="sk-wave-svg sk-wave-near" viewBox="0 0 1440 160" preserveAspectRatio="none">
          <path
            d="M0,0 L1440,0 L1440,68 C1220,126 1010,24 780,78 C540,134 340,28 140,74 C70,90 25,68 0,60 Z"
            fill="#ffffff"
          />
        </svg>
      </div>

      {/* Bottom Organic Animated Blurred White Wave Transition */}
      <div className="sk-hist-wave sk-hist-wave-bottom" aria-hidden="true">
        <svg className="sk-wave-svg sk-wave-far" viewBox="0 0 1440 160" preserveAspectRatio="none">
          <path
            d="M0,160 L1440,160 L1440,70 C1240,22 1040,118 820,64 C600,12 420,116 210,68 C100,44 40,86 0,74 Z"
            fill="#ffffff"
          />
        </svg>
        <svg className="sk-wave-svg sk-wave-near" viewBox="0 0 1440 160" preserveAspectRatio="none">
          <path
            d="M0,160 L1440,160 L1440,94 C1210,34 990,132 760,82 C520,30 310,128 110,84 C50,70 18,90 0,98 Z"
            fill="#ffffff"
          />
        </svg>
      </div>

      <div className="sk-wrap sk-hist-inner">
        {/* Header Row */}
        <div className="sk-hist-head">
          <div>
            <h3>
              {lang === "az" ? (
                <>
                  <BitcoinWordmarkInline size="lg" /> Bazarı və <Logo81LBInline size="lg" /> Daxili Qiyməti.
                </>
              ) : (
                <>
                  <BitcoinWordmarkInline size="lg" /> Market vs <Logo81LBInline size="lg" /> Internal Quote.
                </>
              )}
            </h3>
            <p>
              {t(
                "Historical Bitcoin market prices from July 2010 (+$0.03 spread) with permanent live continuation. Hover any point to compare.",
                "2010-cu ilin iyulundan (+$0.03 fərq) etibarən tarixi Bitcoin bazar qiymətləri və daimi canlı davamlılıq. İstənilən nöqtənin üzərində kursoru saxlayıb müqayisə edin."
              )}
            </p>
          </div>

          <div className="sk-hist-controls">
            <div className="sk-hist-seg" role="group" aria-label="Chart timeframe">
              {(["24H", "1W", "1M", "1Y", "ALL"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={range === r}
                  onClick={() => {
                    setRange(r);
                    setHoverIdx(null);
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3 Real Glass Live Readout Pods */}
        <div className="sk-hist-kpis">
          <div className="sk-hist-kpi">
            <small>
              <span className="sk-hist-swatch sk-swatch-internal" aria-hidden="true" />
              <Logo81LBInline size="sm" /> {t("Internal Quote", "Daxili Qiymət")}
              {activePoint
                ? ` · ${fmtTooltipDate(activePoint.ts, lang, range, activePoint.isLive)}`
                : ""}
            </small>
            <strong>{activePoint ? fmtUsdSmart(activePoint.internal) : "—"}</strong>
          </div>

          <div className="sk-hist-kpi">
            <small>
              <span className="sk-hist-swatch sk-swatch-market" aria-hidden="true" />
              {t("Real Market", "Real Bazar")} <BitcoinWordmarkInline size="sm" /> / USD
            </small>
            <strong className={activePoint?.isLive && tickDir === "up" ? "sk-tick-up" : ""}>
              {activePoint ? fmtUsdSmart(activePoint.market) : "—"}
            </strong>
          </div>

          <div className="sk-hist-kpi sk-hist-kpi-accent">
            <small>
              <Logo81LBInline size="sm" /> {t("Price Difference", "Qiymət Fərqi")}
            </small>
            <strong>
              {activePoint ? (
                <>
                  +{fmtUsdSmart(activePoint.spread)}
                  <span className="sk-spread-pill">+{spreadPct.toFixed(2)}%</span>
                </>
              ) : (
                "—"
              )}
            </strong>
          </div>
        </div>

        {/* Interactive Dual-Curve SVG Stage */}
        <div className="sk-hist-canvas-shell">
          {loading ? (
            <div className="sk-hist-loading">
              {t("Loading live BTC market history…", "Canlı BTC bazar tarixçəsi yüklənir…")}
            </div>
          ) : loadError || !geometry || !activePoint || !activeMarketCoord || !activeInternalCoord ? (
            <div className="sk-hist-loading">
              {t(
                "Live historical feed temporarily unavailable.",
                "Tarixi bazar məlumatı müvəqqəti əlçatan deyil."
              )}
            </div>
          ) : (
            <>
              <svg
                ref={svgRef}
                className="sk-hist-svg"
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={t(
                  "Interactive Bitcoin price chart comparing Market BTC and 81LB Internal Quote",
                  "Real BTC və 81LB daxili qiymət müqayisə qrafiki"
                )}
                onMouseMove={(e) => handlePointer(e.clientX)}
                onMouseLeave={() => setHoverIdx(null)}
                onTouchMove={(e) => {
                  if (e.touches[0]) handlePointer(e.touches[0].clientX);
                }}
                onTouchEnd={() => setHoverIdx(null)}
              >
                <defs>
                  <linearGradient id="skHistFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
                    <stop offset="55%" stopColor="rgba(180,190,210,0.06)" />
                    <stop offset="100%" stopColor="rgba(10,12,16,0)" />
                  </linearGradient>
                  <linearGradient id="skHistSpread" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="rgba(52,211,153,0.3)" />
                    <stop offset="100%" stopColor="rgba(110,231,183,0.36)" />
                  </linearGradient>
                  <filter id="skHistGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.8" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Horizontal Gridlines & Y Labels */}
                {geometry.yTicks.map((tick) => (
                  <g key={tick.v}>
                    <line
                      x1={padL}
                      x2={W - padR}
                      y1={tick.y}
                      y2={tick.y}
                      stroke="rgba(228,231,238,0.1)"
                      strokeDasharray="3 5"
                    />
                    <text
                      x={padL - 10}
                      y={tick.y + 4}
                      textAnchor="end"
                      fill="rgba(212,216,224,0.64)"
                      fontSize="11"
                      fontFamily="ui-monospace, SFMono-Regular, Consolas, monospace"
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                {/* X-Axis Labels */}
                {geometry.xTicks.map((xt) => (
                  <text
                    key={`${xt.x}-${xt.label}`}
                    x={xt.x}
                    y={H - 12}
                    textAnchor="middle"
                    fill="rgba(212,216,224,0.66)"
                    fontSize="11"
                    fontFamily="ui-monospace, SFMono-Regular, Consolas, monospace"
                  >
                    {xt.label}
                  </text>
                ))}

                {/* Soft Underfill & Spread Ribbon */}
                <path d={geometry.internalFillPath} fill="url(#skHistFill)" />
                <path d={geometry.spreadAreaPath} fill="url(#skHistSpread)" />

                {/* Real Market BTC Curve */}
                <path
                  d={geometry.marketPath}
                  fill="none"
                  stroke="rgba(202,210,224,0.78)"
                  strokeWidth="1.9"
                  strokeDasharray="5 4"
                  strokeLinejoin="round"
                />

                {/* 81LB Internal Quote Glowing Curve */}
                <path
                  d={geometry.internalPath}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  filter="url(#skHistGlow)"
                />

                {/* Precision Crosshair */}
                <line
                  x1={activeInternalCoord[0]}
                  x2={activeInternalCoord[0]}
                  y1={padT}
                  y2={H - padB}
                  stroke="rgba(255,255,255,0.36)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={activeInternalCoord[1]}
                  y2={activeInternalCoord[1]}
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1"
                />

                {/* Live Pulsing Radar Ring on Rightmost Live Point */}
                <g>
                  <circle
                    cx={geometry.lastCoord[0]}
                    cy={geometry.lastCoord[1]}
                    r="9"
                    fill="rgba(52,211,153,0.22)"
                    className="sk-hist-live-ring"
                  />
                  <circle
                    cx={geometry.lastCoord[0]}
                    cy={geometry.lastCoord[1]}
                    r="4"
                    fill="#34d399"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </g>

                {/* Active Hover Dual Nodes */}
                <circle
                  cx={activeMarketCoord[0]}
                  cy={activeMarketCoord[1]}
                  r="5"
                  fill="#111318"
                  stroke="#d4d8e2"
                  strokeWidth="2"
                />
                <circle
                  cx={activeInternalCoord[0]}
                  cy={activeInternalCoord[1]}
                  r="6.5"
                  fill="#ffffff"
                  stroke="#34d399"
                  strokeWidth="2.5"
                />
              </svg>

              {/* Floating Real Glass Crosshair Tooltip */}
              {hoverIdx !== null && (
                <div
                  className={`sk-hist-tooltip${flipTooltipLeft ? " sk-hist-tooltip-left" : ""}`}
                  style={{ left: `${tooltipLeftPct}%` }}
                >
                  <div className="sk-hist-tt-date">
                    <span>{fmtTooltipDate(activePoint.ts, lang, range, activePoint.isLive)}</span>
                    {activePoint.isLive && <span className="sk-live-dot" style={{ margin: 0 }} />}
                  </div>
                  <div className="sk-hist-tt-row">
                    <span>{t("81LB Quote", "81LB Qiyməti")}</span>
                    <strong>{fmtUsdSmart(activePoint.internal)}</strong>
                  </div>
                  <div className="sk-hist-tt-row">
                    <span>{t("Real BTC", "Real BTC")}</span>
                    <b>{fmtUsdSmart(activePoint.market)}</b>
                  </div>
                  <div className="sk-hist-tt-diff">
                    <span>{t("Difference", "Fərq")}</span>
                    <strong>
                      +{fmtUsdSmart(activePoint.spread)} (+{spreadPct.toFixed(2)}%)
                    </strong>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Legend Bar */}
        <div className="sk-hist-foot">
          <div className="sk-hist-legend">
            <span>
              <i className="sk-hist-swatch sk-swatch-internal" />
              {t("81LB Internal Quote", "81LB Daxili Qiymət")}
            </span>
            <span>
              <i className="sk-hist-swatch sk-swatch-market" />
              {t(
                "Real Market BTC / USD (Live)",
                "Real Bazar BTC / USD (Canlı)"
              )}
            </span>
            <span>
              <i className="sk-hist-swatch sk-swatch-spread" />
              {t("81LB Spread ($0.03 in 2010 → Live)", "81LB Fərqi (2010-da $0.03 → Canlı)")}
            </span>
          </div>
          <span className="sk-hist-hint">
            {t(
              "Hover any point to inspect exact market & 81LB prices",
              "Dəqiq bazar və 81LB qiymətlərini görmək üçün kursoru qrafik üzərində gəzdirin"
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
