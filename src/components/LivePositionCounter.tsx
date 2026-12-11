"use client";

import React, { useEffect, useState } from "react";

interface LivePositionCounterProps {
  startedAt: string;
  maturesAt: string;
  projectedUsd: number;
  status: "ACTIVE" | "MATURED";
  t: (en: string, az: string, ru?: string) => string;
}

function fmtUsd2(v: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);
}

function fmtCountdown(remMs: number): string {
  const totalSec = Math.max(0, Math.floor(remMs / 1000));
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}

export default function LivePositionCounter({
  startedAt,
  maturesAt,
  projectedUsd,
  status,
  t,
}: LivePositionCounterProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (status === "MATURED") return;
    const id = setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 100);
    return () => clearInterval(id);
  }, [status]);

  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(maturesAt);
  const totalMs = Math.max(1, endMs - startMs);
  const isDone = status === "MATURED" || now >= endMs;
  const elapsedFrac = isDone ? 1 : Math.min(1, Math.max(0, (now - startMs) / totalMs));
  const remMs = isDone ? 0 : Math.max(0, endMs - now);

  const accrued = projectedUsd * elapsedFrac;
  const perDay = projectedUsd / Math.max(1, totalMs / 86_400_000);

  // Split into $XX,XXX.XX (main) + 4 ticking micro-digits (sub)
  const fixed6 = accrued.toFixed(6);
  const [intPartRaw, decPart] = fixed6.split(".");
  const intFormatted = Number(intPartRaw).toLocaleString("en-US");
  const cents = decPart.slice(0, 2);
  const micro = decPart.slice(2, 6);

  const pct = (elapsedFrac * 100).toFixed(2);

  return (
    <div className="sk-live-pos-box">
      <div className="sk-live-pos-top">
        <span className="sk-live-pos-tag">
          {!isDone && <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />}
          <span>
            {isDone
              ? t("MATURED · CREDITED TO USD", "BİTİB · USD BALANSA KÖÇÜRÜLÜB", "ЗАВЕРШЕНО · ЗАЧИСЛЕНО В USD")
              : t("LIVE EARNINGS COUNTER", "CANLI QAZANC SAYĞACI", "СЧЁТЧИК ДОХОДА LIVE")}
          </span>
        </span>
        <span className="sk-live-pos-rate tabular-nums">
          +{fmtUsd2(perDay)} / {t("day", "gün", "день")}
        </span>
      </div>

      <div className="sk-live-pos-num-row tabular-nums">
        <div className="sk-live-pos-val">
          <span className="sk-live-pos-main">
            ${intFormatted}.{cents}
          </span>
          {!isDone && <span className="sk-live-pos-micro">{micro}</span>}
        </div>
        <div className="sk-live-pos-target">
          / {fmtUsd2(projectedUsd)}
        </div>
      </div>

      <div className="sk-live-pos-bar" aria-hidden="true">
        <div className="sk-live-pos-bar-fill" style={{ width: `${Math.min(100, elapsedFrac * 100)}%` }} />
      </div>

      <div className="sk-live-pos-foot tabular-nums">
        <span>{pct}% {t("completed", "tamamlanıb", "выполнено")}</span>
        <span>
          {isDone
            ? t("Unlocked", "Açılıb", "Разблокировано")
            : `${fmtCountdown(remMs)} ${t("left", "qalıb", "осталось")}`}
        </span>
      </div>
    </div>
  );
}
