import React, { Suspense } from "react";
import { getInitialAppData } from "@/lib/landing-data";
import { SoraKickersApp } from "@/components/SoraKickersApp";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PositionsPage() {
  const { plans, poolCapacity } = await getInitialAppData();
  return (
    <Suspense fallback={null}>
      <SoraKickersApp initialPlans={plans} initialPoolCapacity={poolCapacity} initialView="positions" />
    </Suspense>
  );
}
