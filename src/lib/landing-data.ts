import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PoolCapacityData, TermPlanRow } from "@/components/SoraKickersApp";

const FALLBACK_PLANS: TermPlanRow[] = [
  {
    code: "MONTHLY",
    name_en: "Monthly",
    name_az: "Aylıq",
    months: 1,
    base_rate_bps: 100,
    internal_spread_usd_micro: 5000000000,
  },
  {
    code: "QUARTERLY",
    name_en: "Quarterly",
    name_az: "Rüblük",
    months: 3,
    base_rate_bps: 500,
    internal_spread_usd_micro: 5000000000,
  },
  {
    code: "ANNUAL",
    name_en: "Annual",
    name_az: "İllik",
    months: 12,
    base_rate_bps: 2200,
    internal_spread_usd_micro: 5000000000,
  },
];

const FALLBACK_POOL: PoolCapacityData = {
  capacity_limit_sats: 5000000000000,
  institutional_allocation_sats: 478224000000,
  user_locked_sats: 0,
  total_allocated_sats: 478224000000,
  remaining_sats: 4521776000000,
  active_positions_count: 0,
  updated_at: new Date().toISOString(),
};

export async function getInitialAppData(): Promise<{
  plans: TermPlanRow[];
  poolCapacity: PoolCapacityData;
}> {
  let plans: TermPlanRow[] = FALLBACK_PLANS;
  let poolCapacity: PoolCapacityData = FALLBACK_POOL;

  try {
    const supabase = await createSupabaseServerClient();
    const [plansRes, poolRes] = await Promise.all([
      supabase
        .from("term_plans")
        .select("code, name_en, name_az, months, base_rate_bps, internal_spread_usd_micro")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.rpc("get_public_pool_capacity"),
    ]);

    if (plansRes.data && plansRes.data.length > 0) {
      plans = plansRes.data.map((r) => ({
        code: String(r.code),
        name_en: String(r.name_en),
        name_az: String(r.name_az),
        months: Number(r.months),
        base_rate_bps: Number(r.base_rate_bps),
        internal_spread_usd_micro: Number(r.internal_spread_usd_micro),
      }));
    }

    if (poolRes.data) {
      poolCapacity = {
        capacity_limit_sats: Number(poolRes.data.capacity_limit_sats),
        institutional_allocation_sats: Number(poolRes.data.institutional_allocation_sats),
        user_locked_sats: Number(poolRes.data.user_locked_sats),
        total_allocated_sats: Number(poolRes.data.total_allocated_sats),
        remaining_sats: Number(poolRes.data.remaining_sats),
        active_positions_count: Number(poolRes.data.active_positions_count),
        updated_at: String(poolRes.data.updated_at),
      };
    }
  } catch {
    // Fallback ensures SSR HTML is always complete
  }

  return { plans, poolCapacity };
}
