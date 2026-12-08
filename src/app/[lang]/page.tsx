import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInitialAppData } from "@/lib/landing-data";
import { LANG_META, SUPPORTED_LANGS, isSupportedLang, type Lang } from "@/lib/i18n";
import { SEO_BY_LANG } from "@/lib/translations";
import { SITE_URL } from "@/lib/seo";
import { isTodayBakuAdminSlug } from "@/lib/admin-route";
import { SoraKickersApp } from "@/components/SoraKickersApp";
import { AdminConsole } from "@/components/AdminConsole";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;

  if (isTodayBakuAdminSlug(lang)) {
    return {
      title: { absolute: "81LB Command Center" },
      robots: { index: false, follow: false, nocache: true },
    };
  }

  if (!isSupportedLang(lang)) {
    return { robots: { index: false, follow: false } };
  }

  const seo = SEO_BY_LANG[lang];
  const meta = LANG_META[lang];
  const pageUrl = `${SITE_URL}/${lang}`;
  const ogImage = `${SITE_URL}/media/hero-cards.webp`;

  const languages: Record<string, string> = { "x-default": `${SITE_URL}/en` };
  for (const code of SUPPORTED_LANGS) {
    languages[code] = `${SITE_URL}/${code}`;
  }

  return {
    title: { absolute: seo.title },
    description: seo.description,
    alternates: {
      canonical: pageUrl,
      languages,
    },
    openGraph: {
      type: "website",
      locale: meta.ogLocale,
      url: pageUrl,
      siteName: "81LB",
      title: seo.title,
      description: seo.description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: seo.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [ogImage],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function LangHomeOrAdminPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;

  if (isTodayBakuAdminSlug(lang)) {
    return <AdminConsole initialTab="overview" />;
  }

  if (!SUPPORTED_LANGS.includes(lang as Lang)) notFound();
  const { plans, poolCapacity } = await getInitialAppData();
  return (
    <Suspense fallback={null}>
      <SoraKickersApp
        initialPlans={plans}
        initialPoolCapacity={poolCapacity}
        initialView="home"
        initialLang={lang as Lang}
      />
    </Suspense>
  );
}
