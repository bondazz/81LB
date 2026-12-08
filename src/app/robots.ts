import type { MetadataRoute } from "next";
import { SUPPORTED_LANGS } from "@/lib/i18n";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://81-lb.vercel.app";

export default function robots(): MetadataRoute.Robots {
  const disallow: string[] = [
    "/api/",
    "/admin",
    "/overview",
    "/positions",
    "/wallet",
    "/referrals",
    "/support",
    "/history",
    "/account",
  ];
  for (const code of SUPPORTED_LANGS) {
    disallow.push(
      `/${code}/overview`,
      `/${code}/positions`,
      `/${code}/wallet`,
      `/${code}/referrals`,
      `/${code}/support`,
      `/${code}/history`,
      `/${code}/account`,
      `/${code}/admin`
    );
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow,
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
