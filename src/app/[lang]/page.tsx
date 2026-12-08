import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInitialAppData } from "@/lib/landing-data";
import { LANG_META, SUPPORTED_LANGS, isSupportedLang, type Lang } from "@/lib/i18n";
import { SEO_BY_LANG } from "@/lib/translations";
import { isTodayBakuAdminSlug } from "@/lib/admin-route";
import { SoraKickersApp } from "@/components/SoraKickersApp";
import { AdminConsole } from "@/components/AdminConsole";

export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://81-lb.vercel.app";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;

  if (isTodayBakuAdminSlug(lang)) {
    return {
      title: "81LB Command Center",
      robots: { index: false, follow: false, nocache: true },
    };
  }

  if (!isSupportedLang(lang)) {
    return { robots: { index: false, follow: false } };
  }

  const seo = SEO_BY_LANG[lang];
  const meta = LANG_META[lang];
  const languages: Record<string, string> = { "x-default": `${SITE_URL}/en` };
  for (const code of SUPPORTED_LANGS) {
    languages[code] = `${SITE_URL}/${code}`;
  }

  return {
    title: seo.title,
    description: seo.description,
    keywords: seo.keywords,
    alternates: {
      canonical: `${SITE_URL}/${lang}`,
      languages,
    },
    openGraph: {
      type: "website",
      locale: meta.ogLocale,
      url: `${SITE_URL}/${lang}`,
      siteName: "81LB",
      title: seo.title,
      description: seo.description,
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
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

  // Dynamic Baku-time Admin Portal: /adminDDMMYY (e.g. /admin081226)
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
