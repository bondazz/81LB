"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Lang } from "@/lib/i18n";

type BannerFormat = "story" | "post";

interface ReferralShareStudioProps {
  username: string;
  referralCode: string;
  btcPriceUsd?: number;
  spreadUsd?: number;
  lang: Lang;
  t: (en: string, az: string, ru?: string) => string;
}

// Exact official Bitcoin icon SVG data URI (matching BrandInline.tsx)
const BITCOIN_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#f7931a"/><path fill="#ffffff" d="M46.103 27.444c.637-4.258-2.605-6.547-7.038-8.074l1.438-5.768-3.511-.875-1.4 5.616c-.923-.23-1.871-.447-2.813-.662l1.41-5.653-3.509-.875-1.439 5.766c-.764-.174-1.514-.346-2.242-.527l.004-.018-4.842-1.209-.934 3.75s2.605.597 2.55.634c1.422.355 1.679 1.296 1.636 2.042l-1.638 6.571c.098.025.225.061.365.117-.117-.029-.242-.061-.371-.092l-2.296 9.205c-.174.432-.615 1.08-1.609.834.035.051-2.552-.637-2.552-.637l-1.743 4.019 4.569 1.139c.85.213 1.683.436 2.503.646l-1.453 5.834 3.507.875 1.439-5.772c.958.26 1.888.5 2.798.726l-1.434 5.745 3.511.875 1.453-5.823c5.987 1.133 10.489.676 12.384-4.739 1.527-4.36-.076-6.875-3.226-8.515 2.294-.529 4.022-2.038 4.483-5.155zm-8.022 11.249c-1.085 4.36-8.426 2.003-10.806 1.412l1.928-7.729c2.38.594 10.012 1.77 8.878 6.317zm1.086-11.312c-.99 3.966-7.1 1.951-9.082 1.457l1.748-7.01c1.982.494 8.365 1.416 7.334 5.553z"/></svg>`;

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function draw81LBWordmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  align: CanvasTextAlign = "left",
  color = "#ffffff"
) {
  ctx.save();
  ctx.font = `italic 900 ${size}px "Arial Black", "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText("81LB", x, y);
  ctx.restore();
}

export default function ReferralShareStudio({
  username,
  referralCode,
  btcPriceUsd,
  spreadUsd = 5000,
  lang,
  t,
}: ReferralShareStudioProps) {
  const [format, setFormat] = useState<BannerFormat>("story");
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [rendering, setRendering] = useState<boolean>(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shareNote, setShareNote] = useState("");

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://81lb.vault";
  const inviteUrl = `${origin}/${lang}?ref=${encodeURIComponent(referralCode)}`;

  const marketBtc = btcPriceUsd && btcPriceUsd > 0 ? Math.round(btcPriceUsd) : 68400;
  const spreadClean = Math.round(spreadUsd > 0 ? spreadUsd : 5000);
  const internalBtc = marketBtc + spreadClean;

  const shareText = t(
    `Lock Bitcoin with zero trading risk on 81LB (+$${spreadClean.toLocaleString("en-US")} internal quote spread). Join via ${referralCode} for +1% annual welcome boost (and earn 5% direct USD commission on your own referrals):`,
    `81LB-də heç bir ticarət riski olmadan Bitcoin dondur (+$${spreadClean.toLocaleString("en-US")} daxili spred). ${referralCode} kodu ilə qoşul: +1% illik başlanğıc bonusu qazan:`,
    `Фиксируйте Bitcoin без торгового риска в 81LB (внутренний спред +$${spreadClean.toLocaleString("en-US")}). Регистрация по коду ${referralCode} даёт +1% годовых:`
  );

  // Pure Swiss Editorial Monochrome Obsidian & Titanium Banner Renderer (zero neon green, zero AI clutter)
  useEffect(() => {
    let cancelled = false;

    async function renderBanner() {
      setRendering(true);
      try {
        const isStory = format === "story";
        const W = 1080;
        const H = isStory ? 1920 : 1080;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const btcImg = await loadSvgImage(BITCOIN_LOGO_SVG);

        // 1. Matte Architectural Obsidian backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, "#07080a");
        bgGrad.addColorStop(0.55, "#0d0f14");
        bgGrad.addColorStop(1, "#050608");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // 2. Subtle architectural brushed-titanium diagonal sheen (no neon glow)
        ctx.save();
        const sheen = ctx.createLinearGradient(0, H * 0.08, W, H * 0.52);
        sheen.addColorStop(0, "rgba(255,255,255,0)");
        sheen.addColorStop(0.46, "rgba(255,255,255,0.035)");
        sheen.addColorStop(0.5, "rgba(255,255,255,0.065)");
        sheen.addColorStop(0.54, "rgba(255,255,255,0.03)");
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        // 3. Precision Outer Architectural Frame (hairline brushed silver border)
        const pad = isStory ? 56 : 44;
        drawRoundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 40);
        const frameBg = ctx.createLinearGradient(pad, pad, W - pad, H - pad);
        frameBg.addColorStop(0, "rgba(255, 255, 255, 0.05)");
        frameBg.addColorStop(0.35, "rgba(15, 17, 22, 0.72)");
        frameBg.addColorStop(1, "rgba(8, 9, 12, 0.92)");
        ctx.fillStyle = frameBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
        ctx.stroke();

        // 4. Crisp local QR Code
        const qrSize = isStory ? 356 : 276;
        const qrCanvas = document.createElement("canvas");
        await QRCode.toCanvas(qrCanvas, inviteUrl, {
          width: qrSize,
          margin: 2,
          errorCorrectionLevel: "H",
          color: { dark: "#090a0d", light: "#ffffff" },
        });

        const innerX = pad + 56;
        const innerW = W - (pad + 56) * 2;

        if (isStory) {
          // ===================== 9:16 INSTAGRAM STORY (1080 x 1920) =====================
          // Top Masthead: 81LB wordmark + clean Swiss badge
          draw81LBWordmark(ctx, innerX, 166, 66, "left", "#ffffff");

          // Right monochrome capsule
          const pillW = 304;
          const pillH = 50;
          const pillX = W - innerX - pillW;
          const pillY = 120;
          drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 25);
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.drawImage(btcImg, pillX + 12, pillY + 9, 32, 32);
          ctx.font = "600 19px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "#e6e9f0";
          ctx.textAlign = "left";
          ctx.fillText("ZERO TRADING RISK", pillX + 56, pillY + 32);

          // Hairline rule under masthead
          ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(innerX, 210);
          ctx.lineTo(W - innerX, 210);
          ctx.stroke();

          // Swiss Display Headline with official Bitcoin logo
          ctx.textAlign = "left";
          ctx.font = "800 84px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText("Lock", innerX, 344);
          ctx.drawImage(btcImg, innerX + 202, 278, 72, 72);
          ctx.font = "italic 800 84px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillText("bitcoin.", innerX + 286, 344);

          ctx.font = "700 78px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "rgba(224, 228, 236, 0.72)";
          ctx.fillText(
            t("Earn the spread.", "Spreddən qazan.", "Зарабатывай на спреде."),
            innerX,
            436
          );

          ctx.font = "400 30px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "rgba(206, 210, 220, 0.78)";
          ctx.fillText(
            t(
              "No leverage. No market risk. Principal stays in BTC.",
              "Heç bir ticarət riski yoxdur · Əsas məbləğ BTC qalır.",
              "Без плеча и риска · Основной баланс остаётся в BTC."
            ),
            innerX,
            504
          );

          // SWISS MONOCHROME SPREAD COMPARISON TABLE
          const spY = 564;
          const spH = 296;
          drawRoundedRect(ctx, innerX, spY, innerW, spH, 28);
          ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Left column: Market BTC
          ctx.drawImage(btcImg, innerX + 34, spY + 34, 32, 32);
          ctx.font = "600 20px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(206, 210, 220, 0.68)";
          ctx.fillText("MARKET BTC", innerX + 78, spY + 57);

          ctx.font = "700 54px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "rgba(220, 224, 232, 0.72)";
          ctx.fillText(`$${marketBtc.toLocaleString("en-US")}`, innerX + 34, spY + 144);

          // Hairline vertical divider
          ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(W / 2, spY + 34);
          ctx.lineTo(W / 2, spY + 178);
          ctx.stroke();

          // Right column: 81LB Internal Quote
          const rColX = W / 2 + 34;
          draw81LBWordmark(ctx, rColX, spY + 57, 22, "left", "#ffffff");
          ctx.font = "600 20px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "#ffffff";
          ctx.fillText("INTERNAL QUOTE", rColX + 74, spY + 57);

          ctx.font = "800 54px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(`$${internalBtc.toLocaleString("en-US")}`, rColX, spY + 144);

          // Pure White Inverted Swiss Highlight Bar (high-contrast monochrome — zero green)
          drawRoundedRect(ctx, innerX + 24, spY + 204, innerW - 48, 66, 16);
          ctx.fillStyle = "#ffffff";
          ctx.fill();

          ctx.textAlign = "center";
          ctx.font = "800 25px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "#090a0d";
          ctx.fillText(
            `+$${spreadClean.toLocaleString("en-US")} LIVE SPREAD  ·  FIXED USD YIELD`,
            W / 2,
            spY + 246
          );

          // TWO-SIDED REWARD BLOCK (Brushed Titanium Monochrome)
          const rwY = 900;
          drawRoundedRect(ctx, innerX, rwY, innerW, 120, 24);
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.textAlign = "center";
          ctx.font = "600 20px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(212, 216, 226, 0.74)";
          ctx.fillText(
            t(
              "MUTUAL REFERRAL PROGRAMME  ·  BOTH SIDES EARN",
              "İKİTƏRƏFLİ REFERAL PROQRAMI  ·  HƏR İKİ TƏRƏF QAZANIR",
              "РЕФЕРАЛЬНАЯ ПРОГРАММА  ·  ВЫГОДА ДЛЯ ОБОИХ"
            ),
            W / 2,
            rwY + 42
          );
          ctx.font = "800 32px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(
            t(
              "+1% Welcome Boost  ·  5% Direct Yield Commission",
              "+1% Başlanğıc Bonusu  ·  5% Birbaşa Gəlir Payı",
              "+1% Годовых другу  ·  5% Прямой доход в USD"
            ),
            W / 2,
            rwY + 90
          );

          // CLEAN QR SHOWCASE
          const qrBoxSize = qrSize + 44;
          const qrBoxX = (W - qrBoxSize) / 2;
          const qrBoxY = 1076;

          drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.drawImage(qrCanvas, qrBoxX + 22, qrBoxY + 22, qrSize, qrSize);

          // Center 81LB emblem inside QR
          drawRoundedRect(ctx, W / 2 - 42, qrBoxY + qrBoxSize / 2 - 18, 84, 36, 9);
          ctx.fillStyle = "#090a0d";
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 4;
          ctx.stroke();
          draw81LBWordmark(ctx, W / 2, qrBoxY + qrBoxSize / 2 + 8, 20, "center", "#ffffff");

          // Scan caption & Personal Invite Code
          ctx.textAlign = "center";
          ctx.font = "700 30px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(
            t(
              `Scan to join via @${username}`,
              `@${username} dəvəti ilə qoşulmaq üçün oxut`,
              `Сканируйте для входа от @${username}`
            ),
            W / 2,
            qrBoxY + qrBoxSize + 70
          );

          const cW = 440;
          const cH = 72;
          drawRoundedRect(ctx, (W - cW) / 2, qrBoxY + qrBoxSize + 102, cW, cH, 18);
          ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.font = "700 28px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(`CODE: ${referralCode}`, W / 2, qrBoxY + qrBoxSize + 148);

          // Swiss Footer
          ctx.font = "500 19px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(212, 216, 224, 0.48)";
          ctx.fillText("81LB  ·  LOCKED BITCOIN TERM WALLET  ·  12-WORD RECOVERY", W / 2, H - pad - 40);
        } else {
          // ===================== 1:1 SQUARE POST (1080 x 1080) =====================
          draw81LBWordmark(ctx, innerX, 138, 56, "left", "#ffffff");

          const pillW = 296;
          const pillH = 46;
          const pillX = W - innerX - pillW;
          const pillY = 96;
          drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 23);
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.drawImage(btcImg, pillX + 12, pillY + 8, 30, 30);
          ctx.font = "600 18px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "#e6e9f0";
          ctx.textAlign = "left";
          ctx.fillText("ZERO TRADING RISK", pillX + 52, pillY + 29);

          // Hairline divider
          ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(innerX, 174);
          ctx.lineTo(W - innerX, 174);
          ctx.stroke();

          // Display Headline
          ctx.font = "800 66px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText("Lock", innerX, 266);
          ctx.drawImage(btcImg, innerX + 162, 214, 56, 56);
          ctx.font = "italic 800 66px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillText("bitcoin.", innerX + 228, 266);

          ctx.font = "700 62px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "rgba(224, 228, 236, 0.72)";
          ctx.fillText(
            t("Earn the spread.", "Spreddən qazan.", "Зарабатывай на спреде."),
            innerX,
            340
          );

          // Left Column: Monochrome Spread Table + Reward Card
          const colW = 516;
          const spY = 398;
          drawRoundedRect(ctx, innerX, spY, colW, 252, 24);
          ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.font = "600 18px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(206, 210, 220, 0.66)";
          ctx.fillText("MARKET BTC", innerX + 28, spY + 46);
          ctx.fillStyle = "#ffffff";
          ctx.fillText("81LB INTERNAL", innerX + 266, spY + 46);

          ctx.font = "700 42px system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "rgba(220, 224, 232, 0.72)";
          ctx.fillText(`$${marketBtc.toLocaleString("en-US")}`, innerX + 28, spY + 112);
          ctx.font = "800 42px system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(`$${internalBtc.toLocaleString("en-US")}`, innerX + 266, spY + 112);

          // Pure white inverted spread pill (zero green)
          drawRoundedRect(ctx, innerX + 22, spY + 160, colW - 44, 66, 14);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.font = "800 21px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "#090a0d";
          ctx.fillText(
            `+$${spreadClean.toLocaleString("en-US")} LIVE SPREAD  ·  ZERO RISK`,
            innerX + 42,
            spY + 201
          );

          // Two-sided bonus card
          const rwY = 678;
          drawRoundedRect(ctx, innerX, rwY, colW, 184, 24);
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.font = "600 17px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(212, 216, 226, 0.74)";
          ctx.fillText(
            t("+1% FRIEND BOOST  ·  5% YIELD SHARE", "+1% DOST BONUSU  ·  5% GƏLİR PAYI", "+1% ДРУГУ  ·  5% ДОХОД В USD"),
            innerX + 28,
            rwY + 46
          );
          ctx.font = "800 32px system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(`@${username}`, innerX + 28, rwY + 100);
          ctx.font = "700 24px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(228, 231, 238, 0.84)";
          ctx.fillText(`CODE: ${referralCode}`, innerX + 28, rwY + 150);

          // Right Column: Crisp QR Showcase
          const qrBoxSize = qrSize + 44;
          const qrBoxX = W - innerX - qrBoxSize;
          const qrBoxY = 398;

          drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.drawImage(qrCanvas, qrBoxX + 22, qrBoxY + 22, qrSize, qrSize);

          drawRoundedRect(
            ctx,
            qrBoxX + qrBoxSize / 2 - 36,
            qrBoxY + qrBoxSize / 2 - 16,
            72,
            32,
            8
          );
          ctx.fillStyle = "#090a0d";
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3;
          ctx.stroke();
          draw81LBWordmark(ctx, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize / 2 + 7, 17, "center", "#ffffff");

          ctx.textAlign = "center";
          ctx.font = "700 22px system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(
            t("Scan to register", "Qeydiyyat üçün oxut", "Сканируйте для входа"),
            qrBoxX + qrBoxSize / 2,
            qrBoxY + qrBoxSize + 48
          );
          ctx.font = "600 17px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(216, 220, 230, 0.76)";
          ctx.fillText(
            t("+1% BOOST LOCKED IN", "+1% BONUS AKTİVDİR", "+1% БОНУС АКТИВЕН"),
            qrBoxX + qrBoxSize / 2,
            qrBoxY + qrBoxSize + 80
          );

          // Footer
          ctx.textAlign = "left";
          ctx.font = "500 18px ui-monospace, SFMono-Regular, Consolas, monospace";
          ctx.fillStyle = "rgba(212, 216, 224, 0.48)";
          ctx.fillText("81LB  ·  LOCKED BITCOIN  ·  ZERO TRADING RISK  ·  12-WORD RECOVERY", innerX, H - pad - 34);
        }

        if (!cancelled) {
          setPreviewUrl(canvas.toDataURL("image/png"));
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    renderBanner();
    return () => {
      cancelled = true;
    };
  }, [format, inviteUrl, username, referralCode, marketBtc, internalBtc, spreadClean, t]);

  function handleDownloadPng() {
    if (!previewUrl) return;
    const a = document.createElement("a");
    a.href = previewUrl;
    a.download = `81lb-invite-${username}-${format}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShareNote(
      t(
        "HD banner saved! Ready to share on Instagram.",
        "HD banner yadda saxlanıldı! Instagram-da paylaşmağa hazırdır.",
        "HD-баннер сохранён! Готов для публикации в Instagram."
      )
    );
    setTimeout(() => setShareNote(""), 3500);
  }

  async function handleNativeShare() {
    setShareNote("");
    try {
      if (previewUrl && typeof navigator !== "undefined" && navigator.share) {
        const res = await fetch(previewUrl);
        const blob = await res.blob();
        const file = new File([blob], `81lb-invite-${username}-${format}.png`, {
          type: "image/png",
        });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "81LB · Locked Bitcoin Vault",
            text: shareText,
            url: inviteUrl,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: "81LB · Locked Bitcoin Vault",
          text: shareText,
          url: inviteUrl,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }
    await navigator.clipboard.writeText(`${shareText} ${inviteUrl}`);
    setCopiedLink(true);
    setShareNote(
      t(
        "Invite link & message copied for sharing!",
        "Paylaşım üçün dəvət linki və mətn kopyalandı!",
        "Ссылка и текст приглашения скопированы!"
      )
    );
    setTimeout(() => {
      setCopiedLink(false);
      setShareNote("");
    }, 3000);
  }

  return (
    <div className="sk-ref-studio">
      {/* Left: Live HD Banner Preview + Format Toggle */}
      <div className="sk-ref-preview-wrap">
        <div className="sk-ref-format-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={format === "story"}
            className={format === "story" ? "sk-ref-tab-active" : ""}
            onClick={() => setFormat("story")}
          >
            {t("Story 9:16", "Story 9:16", "Сторис 9:16")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={format === "post"}
            className={format === "post" ? "sk-ref-tab-active" : ""}
            onClick={() => setFormat("post")}
          >
            {t("Post 1:1", "Post 1:1", "Пост 1:1")}
          </button>
        </div>

        <div className="sk-ref-canvas-frame">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`81LB ${format} referral banner for @${username}`}
            />
          ) : (
            <div
              style={{
                aspectRatio: format === "story" ? "9 / 16" : "1 / 1",
                display: "grid",
                placeItems: "center",
                fontSize: 12,
                color: "rgba(212,216,224,0.7)",
              }}
            >
              {rendering
                ? t("Generating HD banner…", "HD banner hazırlanır…", "Создание HD-баннера…")
                : ""}
            </div>
          )}
        </div>
      </div>

      {/* Right: Code, Link, HD Download & Social Share */}
      <div className="sk-ref-controls">
        <div className="sk-ref-code-row">
          <div>
            <small>{t("Personal invite code", "Şəxsi dəvət kodunuz", "Личный код приглашения")}</small>
            <strong>{referralCode}</strong>
          </div>
          <button
            type="button"
            className="sk-outline sk-sm"
            onClick={async () => {
              await navigator.clipboard.writeText(referralCode);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 2000);
            }}
          >
            {copiedCode
              ? t("Copied!", "Kopyalandı!", "Скопировано!")
              : t("Copy code", "Kodu kopyala", "Копировать")}
          </button>
        </div>

        <div>
          <label style={{ fontSize: 12, marginBottom: 6, color: "rgba(212,216,224,0.76)" }}>
            {t("Direct referral link (QR scans here)", "Birbaşa referal linki (QR bura yönləndirir)", "Прямая реферальная ссылка")}
          </label>
          <div className="sk-ref-link-row">
            <input readOnly value={inviteUrl} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className="sk-outline sk-sm"
              onClick={async () => {
                await navigator.clipboard.writeText(inviteUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
            >
              {copiedLink
                ? t("Copied!", "Kopyalandı!", "Готово!")
                : t("Copy", "Kopyala", "Копия")}
            </button>
          </div>
        </div>

        <div className="sk-ref-actions-grid">
          <button
            type="button"
            className="sk-primary"
            disabled={!previewUrl}
            onClick={handleDownloadPng}
          >
            {t("Download HD PNG", "HD Banner Yüklə", "Скачать HD PNG")}
          </button>
          <button
            type="button"
            className="sk-outline"
            disabled={!previewUrl}
            onClick={handleNativeShare}
          >
            {t("Share banner", "Banneri Paylaş", "Поделиться")}
          </button>
        </div>

        <div className="sk-ref-social-row">
          <a
            className="sk-ref-social-btn"
            href={`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noreferrer"
          >
            Telegram
          </a>
          <a
            className="sk-ref-social-btn"
            href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${inviteUrl}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
          <a
            className="sk-ref-social-btn"
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(inviteUrl)}`}
            target="_blank"
            rel="noreferrer"
          >
            X / Twitter
          </a>
        </div>

        <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: "rgba(212,216,224,0.78)" }}>
          {t(
            "Earn 5% of your referrals' USD yield directly to your withdrawable balance — even with 0 BTC deposited. Your invited friends also get +1% annualized welcome boost immediately.",
            "Özünüz BTC yükləməsəniz belə, dəvət etdiyiniz dostlarınızın gəlirinin 5%-i birbaşa çıxarıla bilən USD balansınıza köçürülür. Dostunuz isə dərhal +1% illik başlanğıc bonusu qazanır.",
            "Получайте 5% от дохода ваших рефералов прямо на доступный USD-баланс — даже без собственного депозита. Ваши друзья также сразу получают +1% годовых."
          )}
        </p>

        {shareNote && (
          <div className="sk-ok" style={{ padding: "8px 12px", borderRadius: 10, marginTop: 0 }}>
            {shareNote}
          </div>
        )}
      </div>
    </div>
  );
}
