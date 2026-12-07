"use client";

import React, { useEffect, useState } from "react";

/**
 * Generates a real Snell's-law rounded-bezel optical displacement map (R = dx, G = dy)
 * for SVG <feDisplacementMap> so `backdrop-filter: url(#sk-real-glass)` physically bends
 * and magnifies the pixels behind the glass card around its curved edges — true Real Glass,
 * not flat CSS blur.
 */
function buildBevelDisplacementMap(
  width = 360,
  height = 180,
  radius = 36,
  bezel = 46
): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const img = ctx.createImageData(width, height);
  const data = img.data;

  const hx = width / 2 - radius;
  const hy = height / 2 - radius;

  // Signed distance function to a rounded rectangle centered at (width/2, height/2)
  function sdf(px: number, py: number): number {
    const qx = Math.abs(px - width / 2) - hx;
    const qy = Math.abs(py - height / 2) - hy;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    const inside = Math.min(Math.max(qx, qy), 0);
    return outside + inside - radius;
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const d = sdf(x + 0.5, y + 0.5);

      let r = 128;
      let g = 128;

      if (d <= 0) {
        const edgeDist = -d;
        // Smooth dome + strong thick curved glass bezel refraction near edges
        const normX = (x - width / 2) / (width / 2);
        const normY = (y - height / 2) / (height / 2);

        // Subtle central lens magnification
        let dx = normX * 0.14;
        let dy = normY * 0.14;

        if (edgeDist < bezel) {
          // Compute outward unit normal via finite differences
          const eps = 1.0;
          const gx = sdf(x + 0.5 + eps, y + 0.5) - sdf(x + 0.5 - eps, y + 0.5);
          const gy = sdf(x + 0.5, y + 0.5 + eps) - sdf(x + 0.5, y + 0.5 - eps);
          const len = Math.hypot(gx, gy) || 1;
          const nx = gx / len;
          const ny = gy / len;

          // Non-linear Snell bevel curve (steep optical bend near outer glass edge)
          const t = 1 - edgeDist / bezel;
          const bend = Math.pow(t, 1.85) * 0.92;
          dx += nx * bend;
          dy += ny * bend;
        }

        r = Math.max(0, Math.min(255, Math.round(128 + dx * 127)));
        g = Math.max(0, Math.min(255, Math.round(128 + dy * 127)));
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

export function RealGlassFilter() {
  const [mapUrl, setMapUrl] = useState<string>("");

  useEffect(() => {
    setMapUrl(buildBevelDisplacementMap(360, 180, 36, 46));
  }, []);

  if (!mapUrl) return null;

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: "fixed", pointerEvents: "none", opacity: 0 }}
    >
      <defs>
        <filter
          id="sk-real-glass"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={mapUrl}
            x="0"
            y="0"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="bevelMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="bevelMap"
            scale="46"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          <feGaussianBlur in="refracted" stdDeviation="0.55" result="softRefracted" />
        </filter>
      </defs>
    </svg>
  );
}
