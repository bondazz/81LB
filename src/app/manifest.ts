import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "81LB — Locked Bitcoin Term Wallet",
    short_name: "81LB",
    description:
      "8 (Continuity) · 1 (Bitcoin Only) · LB (Locked Bitcoin). Choose a fixed Bitcoin term, preview your valuation and commission, and recover your profile with 12 words.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#171719",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
