import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { getInitialAppData } from "@/lib/landing-data";
import { SUPPORTED_LANGS, type Lang } from "@/lib/i18n";
import { SoraKickersApp } from "@/components/SoraKickersApp";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function LangReferralsPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!SUPPORTED_LANGS.includes(lang as Lang)) notFound();
  const { plans, poolCapacity } = await getInitialAppData();
  return (
    <Suspense fallback={null}>
      <SoraKickersApp
        initialPlans={plans}
        initialPoolCapacity={poolCapacity}
        initialView="referrals"
        initialLang={lang as Lang}
      />
    </Suspense>
  );
}
