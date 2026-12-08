import type { MetadataRoute } from "next";
import { SUPPORTED_LANGS } from "@/lib/i18n";
import { SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const languages: Record<string, string> = {};
  for (const code of SUPPORTED_LANGS) {
    languages[code] = `${SITE_URL}/${code}`;
  }

  return [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
      alternates: { languages },
    },
    ...SUPPORTED_LANGS.map((code) => ({
      url: `${SITE_URL}/${code}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: code === "en" ? 1 : 0.9,
      alternates: { languages },
    })),
  ];
}
