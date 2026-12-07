import React, { Suspense } from "react";
import { getInitialAppData } from "@/lib/landing-data";
import { SoraKickersApp } from "@/components/SoraKickersApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { plans, poolCapacity } = await getInitialAppData();
  return (
    <Suspense
      fallback={
        <div className="sk-root" style={{ padding: "80px 24px", textAlign: "center" }}>
          Loading 81LB…
        </div>
      }
    >
      <SoraKickersApp initialPlans={plans} initialPoolCapacity={poolCapacity} initialView="home" />
    </Suspense>
  );
}
