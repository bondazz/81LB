import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { getInitialAppData } from "@/lib/landing-data";
import { SUPPORTED_LANGS, type Lang } from "@/lib/i18n";
import { isTodayBakuAdminSlug } from "@/lib/admin-route";
import { SoraKickersApp } from "@/components/SoraKickersApp";
import { AdminConsole } from "@/components/AdminConsole";

export const dynamic = "force-dynamic";

export default async function LangHomeOrAdminPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;

  // Dynamic Baku-time Admin Portal: /adminDDMMYY (e.g. /admin071226)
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
