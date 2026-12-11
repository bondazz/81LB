"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { GlassFold } from "@/components/ui/glass-fold";
import AdminSupportInbox from "@/components/AdminSupportInbox";
import AdminTrafficPanel, {
  TrafficKpiStrip,
  type TrafficStatsData,
} from "@/components/AdminTrafficPanel";

type AdminTab = "overview" | "traffic" | "payouts" | "gifts" | "support" | "users" | "deposits" | "positions" | "activity";

interface ProfileItem {
  id: string;
  username_display: string;
  username_normalized: string;
  role: string;
  referral_code: string;
  referred_by_user_id: string | null;
  available_sats: number;
  locked_sats: number;
  settled_usd_micro: number;
  created_at: string;
}

interface DepositAddressItem {
  user_id: string;
  derivation_index: number;
  derivation_path: string;
  address: string;
  network: string;
}

interface OnchainDepositItem {
  id: string;
  user_id: string;
  address: string;
  tx_hash: string;
  vout: number;
  sats: number;
  confirmations: number;
  required_confirmations: number;
  status: "PENDING" | "CONFIRMED";
  created_at: string;
}

interface PositionItem {
  id: string;
  user_id: string;
  plan_code: string;
  principal_sats: number;
  market_price_usd_micro: number;
  internal_price_usd_micro: number;
  effective_rate_bps: number;
  projected_earnings_usd_micro: number;
  status: "ACTIVE" | "MATURED";
  started_at: string;
  matures_at: string;
}

interface WithdrawalItem {
  id: string;
  user_id: string;
  kind: "WITHDRAW_BTC" | "WITHDRAW_USD";
  destination_address: string;
  sats: number;
  usd_micro: number;
  status: "PENDING_REVIEW" | "APPROVED_SENT" | "REJECTED";
  tx_hash: string | null;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface TermPlanItem {
  code: string;
  name_en: string;
  name_az: string;
  months: number;
  base_rate_bps: number;
  internal_spread_usd_micro: number;
  is_active: boolean;
}

interface ActivityItem {
  id: string;
  user_id: string;
  event_type: string;
  title: string;
  amount_display: string;
  detail: string;
  created_at: string;
}

function fmtBtc(sats: number): string {
  return Number((sats / 1e8).toFixed(8)).toString();
}

function fmtUsd(usd: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(usd);
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function AdminConsole({ initialTab = "overview" }: { initialTab?: AdminTab }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [btcSpot, setBtcSpot] = useState<number>(0);

  // Full platform state
  const [profiles, setProfiles] = useState<ProfileItem[]>([]);
  const [addresses, setAddresses] = useState<DepositAddressItem[]>([]);
  const [deposits, setDeposits] = useState<OnchainDepositItem[]>([]);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [plans, setPlans] = useState<TermPlanItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [supportUnread, setSupportUnread] = useState(0);
  const [trafficStats, setTrafficStats] = useState<TrafficStatsData | null>(null);

  // Filters & UI state
  const [userSearch, setUserSearch] = useState("");
  const [payoutFilter, setPayoutFilter] = useState<"ALL" | "PENDING_REVIEW" | "APPROVED_SENT" | "REJECTED">("ALL");
  const [activityUserFilter, setActivityUserFilter] = useState("");
  const [activitySearch, setActivitySearch] = useState("");

  // Payout review inputs
  const [txInputs, setTxInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedBatch, setCopiedBatch] = useState(false);

  // Manual Balance Adjustment Modal
  const [adjUser, setAdjUser] = useState<ProfileItem | null>(null);
  const [adjAsset, setAdjAsset] = useState<"BTC" | "USD">("BTC");
  const [adjSign, setAdjSign] = useState<1 | -1>(1);
  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [adjBusy, setAdjBusy] = useState(false);

  // Gift BTC form state
  const [giftUserId, setGiftUserId] = useState("");
  const [giftBtcStr, setGiftBtcStr] = useState("0.01");
  const [giftNote, setGiftNote] = useState("81LB VIP BTC Gift");
  const [giftBusy, setGiftBusy] = useState(false);

  // Term Plan inline editor & Pool Capacity editor
  const [planDrafts, setPlanDrafts] = useState<Record<string, { ratePct: string; spreadUsd: string; active: boolean }>>({});
  const [poolLimitBtc, setPoolLimitBtc] = useState("50000");
  const [poolBaseBtc, setPoolBaseBtc] = useState("4782.24");
  const [poolUserLockedSats, setPoolUserLockedSats] = useState(0);

  // Toast
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Dedicated Admin-Only Sign-In state (blocks regular users)
  const [adminUser, setAdminUser] = useState("");
  const [adminPass, setAdminPass] = useState("");
  const [adminAuthErr, setAdminAuthErr] = useState("");
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 5000);
  };

  async function handleAdminSignIn(e: React.FormEvent) {
    e.preventDefault();
    setAdminAuthErr("");
    setAdminAuthBusy(true);
    try {
      const norm = adminUser.trim().toLowerCase();
      if (!norm || !adminPass) {
        setAdminAuthErr("Enter administrator username and password.");
        return;
      }
      const email = `${norm}@users.sorakickers.app`;
      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email,
        password: adminPass,
      });
      if (error || !authData.user) {
        setAdminAuthErr("Invalid administrator credentials.");
        return;
      }

      const { data: prof } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (prof?.role !== "ADMIN") {
        // Immediately revoke session for non-admin users attempting to log into Admin Portal
        await supabase.auth.signOut();
        setIsAdmin(false);
        setAdminAuthErr("Access denied. Administrator credentials required.");
        return;
      }

      setAdminPass("");
      await loadAll();
    } finally {
      setAdminAuthBusy(false);
    }
  }

  async function handleAdminSignOut() {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setAdminUser("");
    setAdminPass("");
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setIsAdmin(false);
        return;
      }

      const { data: me } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (me?.role !== "ADMIN") {
        setIsAdmin(false);
        return;
      }

      setIsAdmin(true);

      const [profR, addrR, depR, posR, wdR, planR, actR, spotR, poolR] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("btc_deposit_addresses").select("*").limit(500),
        supabase.from("btc_onchain_deposits").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("term_positions").select("*").order("started_at", { ascending: false }).limit(300),
        supabase.from("withdrawal_requests").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("term_plans").select("*").order("sort_order", { ascending: true }),
        supabase.from("wallet_activity_logs").select("*").order("created_at", { ascending: false }).limit(200),
        fetch("/api/market/btc?spot=1", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        supabase.rpc("get_public_pool_capacity"),
      ]);

      if (spotR?.price) setBtcSpot(Number(spotR.price));
      if (poolR.data) {
        setPoolLimitBtc(String(Number(poolR.data.capacity_limit_sats) / 1e8));
        setPoolBaseBtc(String(Number(poolR.data.institutional_allocation_sats) / 1e8));
        setPoolUserLockedSats(Number(poolR.data.user_locked_sats));
      }
      if (profR.data) {
        setProfiles(
          profR.data.map((p) => ({
            ...p,
            available_sats: Number(p.available_sats),
            locked_sats: Number(p.locked_sats),
            settled_usd_micro: Number(p.settled_usd_micro),
          }))
        );
      }
      if (addrR.data) setAddresses(addrR.data as DepositAddressItem[]);
      if (depR.data) {
        setDeposits(depR.data.map((d) => ({ ...d, sats: Number(d.sats) })) as OnchainDepositItem[]);
      }
      if (posR.data) {
        setPositions(
          posR.data.map((p) => ({
            ...p,
            principal_sats: Number(p.principal_sats),
            market_price_usd_micro: Number(p.market_price_usd_micro),
            internal_price_usd_micro: Number(p.internal_price_usd_micro),
            projected_earnings_usd_micro: Number(p.projected_earnings_usd_micro),
          })) as PositionItem[]
        );
      }
      if (wdR.data) {
        setWithdrawals(
          wdR.data.map((w) => ({
            ...w,
            sats: Number(w.sats),
            usd_micro: Number(w.usd_micro),
          })) as WithdrawalItem[]
        );
      }
      if (planR.data) {
        const list = planR.data.map((pl) => ({
          ...pl,
          base_rate_bps: Number(pl.base_rate_bps),
          internal_spread_usd_micro: Number(pl.internal_spread_usd_micro),
        })) as TermPlanItem[];
        setPlans(list);
        const drafts: Record<string, { ratePct: string; spreadUsd: string; active: boolean }> = {};
        for (const pl of list) {
          drafts[pl.code] = {
            ratePct: (pl.base_rate_bps / 100).toString(),
            spreadUsd: (pl.internal_spread_usd_micro / 1e6).toString(),
            active: pl.is_active,
          };
        }
        setPlanDrafts(drafts);
      }
      if (actR.data) setActivities(actR.data as ActivityItem[]);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  const loadTraffic = useCallback(async () => {
    const { data } = await supabase.rpc("admin_get_traffic_stats");
    if (data && typeof data === "object") {
      setTrafficStats(data as TrafficStatsData);
    }
  }, [supabase]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Auto-refresh live traffic counter every 10 seconds while Admin Console is open
  useEffect(() => {
    if (!isAdmin) return;
    loadTraffic();
    const timer = setInterval(() => {
      if (!document.hidden) loadTraffic();
    }, 10_000);
    return () => clearInterval(timer);
  }, [isAdmin, loadTraffic]);

  // Lookup maps
  const userById = useMemo(() => {
    const map = new Map<string, ProfileItem>();
    for (const p of profiles) map.set(p.id, p);
    return map;
  }, [profiles]);

  const usernameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of profiles) map.set(p.id, p.username_display);
    return map;
  }, [profiles]);

  const addrByUser = useMemo(() => {
    const map = new Map<string, DepositAddressItem>();
    for (const a of addresses) map.set(a.user_id, a);
    return map;
  }, [addresses]);

  // Aggregate KPIs
  const kpis = useMemo(() => {
    let totalAvailSats = 0;
    let totalLockedSats = 0;
    let totalSettledUsdMicro = 0;
    for (const p of profiles) {
      totalAvailSats += p.available_sats;
      totalLockedSats += p.locked_sats;
      totalSettledUsdMicro += p.settled_usd_micro;
    }

    const pendingWds = withdrawals.filter((w) => w.status === "PENDING_REVIEW");
    const pendingWdBtcSats = pendingWds
      .filter((w) => w.kind === "WITHDRAW_BTC")
      .reduce((s, w) => s + w.sats, 0);
    const pendingWdUsdMicro = pendingWds
      .filter((w) => w.kind === "WITHDRAW_USD")
      .reduce((s, w) => s + w.usd_micro, 0);

    const confirmedDeps = deposits.filter((d) => d.status === "CONFIRMED");
    const confirmedDepSats = confirmedDeps.reduce((s, d) => s + d.sats, 0);

    const now = Date.now();
    const activePos = positions.filter((p) => p.status === "ACTIVE");
    const mat7 = activePos.filter((p) => new Date(p.matures_at).getTime() <= now + 7 * 86400000);
    const mat30 = activePos.filter((p) => new Date(p.matures_at).getTime() <= now + 30 * 86400000);
    const dueNow = activePos.filter((p) => new Date(p.matures_at).getTime() <= now);

    return {
      totalUsers: profiles.length,
      totalBtcSats: totalAvailSats + totalLockedSats,
      totalAvailSats,
      totalLockedSats,
      totalSettledUsdMicro,
      pendingWdCount: pendingWds.length,
      pendingWdBtcSats,
      pendingWdUsdMicro,
      confirmedDepCount: confirmedDeps.length,
      confirmedDepSats,
      activePosCount: activePos.length,
      mat7Count: mat7.length,
      mat7Sats: mat7.reduce((s, p) => s + p.principal_sats, 0),
      mat30Count: mat30.length,
      mat30Sats: mat30.reduce((s, p) => s + p.principal_sats, 0),
      dueNowCount: dueNow.length,
    };
  }, [profiles, withdrawals, deposits, positions]);

  const pendingBtcWithdrawals = useMemo(
    () => withdrawals.filter((w) => w.status === "PENDING_REVIEW" && w.kind === "WITHDRAW_BTC"),
    [withdrawals]
  );

  const electrumPayToMany = useMemo(
    () =>
      pendingBtcWithdrawals
        .map((w) => `${w.destination_address}, ${(w.sats / 1e8).toFixed(8)}`)
        .join("\n"),
    [pendingBtcWithdrawals]
  );

  // Filtered views
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => {
      const addr = addrByUser.get(p.id)?.address.toLowerCase() || "";
      return (
        p.username_normalized.includes(q) ||
        p.referral_code.toLowerCase().includes(q) ||
        addr.includes(q)
      );
    });
  }, [profiles, userSearch, addrByUser]);

  const filteredWithdrawals = useMemo(() => {
    if (payoutFilter === "ALL") return withdrawals;
    return withdrawals.filter((w) => w.status === payoutFilter);
  }, [withdrawals, payoutFilter]);

  const filteredActivities = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return activities.filter((a) => {
      if (activityUserFilter && a.user_id !== activityUserFilter) return false;
      if (!q) return true;
      const uname = userById.get(a.user_id)?.username_normalized || "";
      return (
        a.title.toLowerCase().includes(q) ||
        a.detail.toLowerCase().includes(q) ||
        a.event_type.toLowerCase().includes(q) ||
        uname.includes(q)
      );
    });
  }, [activities, activityUserFilter, activitySearch, userById]);

  // Actions
  async function handleReviewWithdrawal(id: string, decision: "APPROVED_SENT" | "REJECTED") {
    setBusyId(id);
    try {
      const { error } = await supabase.rpc("admin_review_withdrawal", {
        p_request_id: id,
        p_decision: decision,
        p_tx_hash: txInputs[id] || null,
        p_note: noteInputs[id] || null,
      });
      if (error) {
        notify("err", error.message);
      } else {
        notify(
          "ok",
          decision === "APPROVED_SENT"
            ? "Withdrawal marked as sent."
            : "Withdrawal rejected and funds refunded to user balance."
        );
        await loadAll();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleBalanceAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjUser) return;
    const num = Number(adjAmount.replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) {
      notify("err", "Enter a positive amount.");
      return;
    }
    setAdjBusy(true);
    try {
      const delta =
        adjAsset === "BTC" ? Math.round(num * 1e8) * adjSign : Math.round(num * 1e6) * adjSign;
      const { error } = await supabase.rpc("admin_adjust_user_balance", {
        p_target_user_id: adjUser.id,
        p_asset: adjAsset,
        p_delta_amount: delta,
        p_reason: adjReason,
      });
      if (error) {
        notify("err", error.message);
        return;
      }
      notify("ok", `@${adjUser.username_display} balance updated and recorded in audit log.`);
      setAdjUser(null);
      setAdjAmount("");
      setAdjReason("");
      await loadAll();
    } finally {
      setAdjBusy(false);
    }
  }

  async function handleSendBtcGift(e: React.FormEvent) {
    e.preventDefault();
    if (!giftUserId) {
      notify("err", "Select a recipient user.");
      return;
    }
    const num = Number(giftBtcStr.replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) {
      notify("err", "Enter a positive BTC amount.");
      return;
    }
    const sats = Math.round(num * 1e8);
    if (sats <= 0) {
      notify("err", "Amount is too small.");
      return;
    }
    setGiftBusy(true);
    try {
      const { data, error } = await supabase.rpc("admin_gift_btc", {
        p_target_user_id: giftUserId,
        p_sats: sats,
        p_note: giftNote.trim() || "81LB VIP BTC Gift",
      });
      if (error) {
        notify("err", error.message);
        return;
      }
      const targetName =
        (data as { username?: string } | null)?.username ||
        userById.get(giftUserId)?.username_display ||
        "user";
      notify("ok", `Gifted +${num} BTC to @${targetName} successfully.`);
      setGiftBtcStr("0.01");
      await loadAll();
    } finally {
      setGiftBusy(false);
    }
  }

  async function handleSavePlan(code: string) {
    const d = planDrafts[code];
    if (!d) return;
    const rateBps = Math.round(Number(d.ratePct.replace(",", ".")) * 100);
    const spreadMicro = Math.round(Number(d.spreadUsd.replace(",", ".")) * 1e6);
    const { error } = await supabase.rpc("admin_update_term_plan", {
      p_code: code,
      p_base_rate_bps: rateBps,
      p_internal_spread_usd_micro: spreadMicro,
      p_is_active: d.active,
    });
    if (error) {
      notify("err", error.message);
    } else {
      notify("ok", `${code} term plan updated.`);
      await loadAll();
    }
  }

  async function handleSavePoolCapacity(e: React.FormEvent) {
    e.preventDefault();
    const lim = Number(poolLimitBtc.replace(",", "."));
    const base = Number(poolBaseBtc.replace(",", "."));
    if (!Number.isFinite(lim) || lim <= 0 || !Number.isFinite(base) || base < 0) {
      notify("err", "Invalid pool limit or allocation values.");
      return;
    }
    const { error } = await supabase.rpc("admin_update_pool_capacity", {
      p_capacity_limit_sats: Math.round(lim * 1e8),
      p_institutional_allocation_sats: Math.round(base * 1e8),
    });
    if (error) {
      notify("err", error.message);
    } else {
      notify("ok", "Pool capacity updated — live across all visitors.");
      await loadAll();
    }
  }

  async function handleSettleAllDue() {
    const { data, error } = await supabase.rpc("admin_settle_all_due_positions");
    if (error) {
      notify("err", error.message);
    } else {
      notify("ok", `${data ?? 0} matured position(s) settled to available balance.`);
      await loadAll();
    }
  }

  const navItems: Array<{ id: AdminTab; label: string; count?: number; alert?: boolean }> = [
    { id: "overview", label: "Overview" },
    {
      id: "traffic",
      label: "Live Traffic",
      count: trafficStats?.live_online,
    },
    {
      id: "payouts",
      label: "Payouts (Manual)",
      count: kpis.pendingWdCount,
      alert: kpis.pendingWdCount > 0,
    },
    {
      id: "gifts",
      label: "Gift BTC",
      count: activities.filter((a) => a.event_type === "BTC_GIFT").length || undefined,
    },
    {
      id: "support",
      label: "Live Support (24/7)",
      count: supportUnread > 0 ? supportUnread : undefined,
      alert: supportUnread > 0,
    },
    { id: "users", label: "Users", count: kpis.totalUsers },
    { id: "deposits", label: "BTC Deposits", count: deposits.length },
    { id: "positions", label: "Positions & Plans", count: kpis.activePosCount },
    { id: "activity", label: "Audit & Activity", count: activities.length },
  ];

  return (
    <div className="adm-shell">
      <GlassFold
        color1="#2b2f38"
        color2="#06070a"
        color3="#d6dae4"
        speed={0.26}
        scale={1.08}
        noise={0.11}
        className="adm-bg"
      />
      <div className="adm-vignette" aria-hidden="true" />

      <header className="adm-header">
        <div className="adm-header-inner">
          <div className="adm-brand">
            <Link href="/" style={{ textDecoration: "none", color: "#ffffff", display: "inline-flex", alignItems: "center" }} aria-label="81LB home">
              <span className="sk-logo-81lb" aria-hidden="true" />
              <span className="sk-sr-only">81LB</span>
            </Link>
            <span className="adm-brand-badge">Command Center</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {btcSpot > 0 && (
              <div className="adm-live-pill">
                <span className="sk-live-dot" style={{ marginRight: 0 }} />
                <span>BTC {fmtUsd(btcSpot)}</span>
              </div>
            )}
            {isAdmin && (
              <>
                <button type="button" className="adm-btn-outline" onClick={loadAll}>
                  Refresh
                </button>
                <button type="button" className="adm-btn-outline" onClick={handleAdminSignOut}>
                  Sign out
                </button>
              </>
            )}
            <Link href="/" className="adm-btn-dark" style={{ textDecoration: "none" }}>
              Main site
            </Link>
          </div>
        </div>
      </header>

      {loading ? (
        <div style={{ padding: "80px 24px", textAlign: "center", color: "rgba(212, 216, 224, 0.76)" }}>
          Loading 81LB Command Center…
        </div>
      ) : !isAdmin ? (
        <div style={{ maxWidth: 440, margin: "86px auto", padding: "0 16px", position: "relative", zIndex: 2 }}>
          <div className="adm-card" style={{ padding: 30 }}>
            <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: "rgba(212, 216, 224, 0.68)", marginBottom: 8 }}>
              RESTRICTED ACCESS · ADMINISTRATORS ONLY
            </div>
            <h2 style={{ fontSize: 24, marginBottom: 8 }}>Admin Sign In</h2>
            <p style={{ color: "rgba(212, 216, 224, 0.76)", fontSize: 13.5, marginBottom: 20 }}>
              Authenticate with an authorized 81LB administrator account. Standard user accounts are not permitted here.
            </p>
            <form onSubmit={handleAdminSignIn} style={{ display: "grid", gap: 14 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 13, color: "rgba(228, 231, 238, 0.86)" }}>
                <span>Administrator username</span>
                <input
                  className="adm-input"
                  autoComplete="username"
                  required
                  value={adminUser}
                  onChange={(e) => setAdminUser(e.target.value)}
                  placeholder="admin"
                />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 13, color: "rgba(228, 231, 238, 0.86)" }}>
                <span>Password</span>
                <input
                  className="adm-input"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={adminPass}
                  onChange={(e) => setAdminPass(e.target.value)}
                  placeholder="••••••••••"
                />
              </label>
              {adminAuthErr && (
                <div className="adm-toast adm-toast-err" style={{ margin: 0 }}>
                  {adminAuthErr}
                </div>
              )}
              <button
                type="submit"
                className="adm-btn-dark"
                disabled={adminAuthBusy}
                style={{ padding: "12px 16px", fontSize: 14, marginTop: 4 }}
              >
                {adminAuthBusy ? "Verifying…" : "Sign in to Command Center"}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="adm-body">
          {/* Sidebar Navigation */}
          <aside className="adm-sidebar">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`adm-nav-btn${tab === item.id ? " adm-active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className={`adm-nav-count${item.alert ? " adm-alert" : ""}`}>
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </aside>

          {/* Main Workspace */}
          <main className="adm-main">
            {toast && (
              <div className={`adm-toast ${toast.kind === "ok" ? "adm-toast-ok" : "adm-toast-err"}`}>
                {toast.text}
              </div>
            )}

            {/* ================= OVERVIEW TAB ================= */}
            {tab === "overview" && (
              <>
                <TrafficKpiStrip
                  stats={trafficStats}
                  onOpenFullTab={() => setTab("traffic")}
                />
                <div className="adm-kpi-grid">
                  <div className="adm-kpi">
                    <div className="adm-kpi-label">Total BTC Liabilities (Available + Locked)</div>
                    <div className="adm-kpi-value">{fmtBtc(kpis.totalBtcSats)} BTC</div>
                    <div className="adm-kpi-sub">
                      {btcSpot > 0 ? `≈ ${fmtUsd((kpis.totalBtcSats / 1e8) * btcSpot)}` : "—"} · Available:{" "}
                      {fmtBtc(kpis.totalAvailSats)} BTC
                    </div>
                  </div>

                  <div className="adm-kpi">
                    <div className="adm-kpi-label">Locked Bitcoin (LB · Active Positions)</div>
                    <div className="adm-kpi-value">{fmtBtc(kpis.totalLockedSats)} BTC</div>
                    <div className="adm-kpi-sub">
                      {kpis.activePosCount} active terms · Maturing in 30d: {kpis.mat30Count} ({fmtBtc(kpis.mat30Sats)} BTC)
                    </div>
                  </div>

                  <div className="adm-kpi">
                    <div className="adm-kpi-label">Pending Manual Withdrawals</div>
                    <div className="adm-kpi-value" style={{ color: kpis.pendingWdCount > 0 ? "#fbbf24" : "#ffffff" }}>
                      {kpis.pendingWdCount} requests
                    </div>
                    <div className="adm-kpi-sub">
                      {fmtBtc(kpis.pendingWdBtcSats)} BTC · {fmtUsd(kpis.pendingWdUsdMicro / 1e6)} USD
                    </div>
                  </div>

                  <div className="adm-kpi">
                    <div className="adm-kpi-label">Confirmed On-Chain Deposits</div>
                    <div className="adm-kpi-value">{fmtBtc(kpis.confirmedDepSats)} BTC</div>
                    <div className="adm-kpi-sub">{kpis.confirmedDepCount} confirmed blockchain transfers</div>
                  </div>

                  <div className="adm-kpi">
                    <div className="adm-kpi-label">Settled USD Yield Liabilities</div>
                    <div className="adm-kpi-value">{fmtUsd(kpis.totalSettledUsdMicro / 1e6)}</div>
                    <div className="adm-kpi-sub">Withdrawable user USD earnings balance</div>
                  </div>

                  <div className="adm-kpi">
                    <div className="adm-kpi-label">Registered Users & Addresses</div>
                    <div className="adm-kpi-value">{kpis.totalUsers}</div>
                    <div className="adm-kpi-sub">{addresses.length} unique bc1q deposit addresses allocated</div>
                  </div>
                </div>

                {/* Quick Action Split */}
                <div className="adm-grid-2">
                  <section className="adm-card">
                    <div className="adm-card-head">
                      <h2>Pending Withdrawals ({kpis.pendingWdCount})</h2>
                      <button type="button" className="adm-btn-outline" onClick={() => setTab("payouts")}>
                        View all
                      </button>
                    </div>
                    {kpis.pendingWdCount === 0 ? (
                      <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)" }}>No withdrawals awaiting review.</p>
                    ) : (
                      <div className="adm-table-wrap">
                        <table className="adm-table">
                          <thead>
                            <tr>
                              <th>User</th>
                              <th>Amount</th>
                              <th>Address</th>
                            </tr>
                          </thead>
                          <tbody>
                            {withdrawals
                              .filter((w) => w.status === "PENDING_REVIEW")
                              .slice(0, 5)
                              .map((w) => (
                                <tr key={w.id}>
                                  <td>@{userById.get(w.user_id)?.username_display ?? "—"}</td>
                                  <td className="tabular-nums">
                                    <strong>
                                      {w.kind === "WITHDRAW_BTC"
                                        ? `${fmtBtc(w.sats)} BTC`
                                        : fmtUsd(w.usd_micro / 1e6)}
                                    </strong>
                                  </td>
                                  <td className="adm-mono">
                                    {w.destination_address.slice(0, 12)}…{w.destination_address.slice(-6)}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="adm-card">
                    <div className="adm-card-head">
                      <h2>Maturity Schedule</h2>
                      {kpis.dueNowCount > 0 && (
                        <button type="button" className="adm-btn-dark" onClick={handleSettleAllDue}>
                          Settle {kpis.dueNowCount} due
                        </button>
                      )}
                    </div>
                    <div style={{ display: "grid", gap: 10, fontSize: 13.5 }} className="tabular-nums">
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(228, 231, 238, 0.12)" }}>
                        <span style={{ color: "rgba(212, 216, 224, 0.76)" }}>Due now (ready to settle)</span>
                        <strong>{kpis.dueNowCount} terms</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(228, 231, 238, 0.12)" }}>
                        <span style={{ color: "rgba(212, 216, 224, 0.76)" }}>Maturing in next 7 days</span>
                        <strong>
                          {kpis.mat7Count} terms · {fmtBtc(kpis.mat7Sats)} BTC
                        </strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
                        <span style={{ color: "rgba(212, 216, 224, 0.76)" }}>Maturing in next 30 days</span>
                        <strong>
                          {kpis.mat30Count} terms · {fmtBtc(kpis.mat30Sats)} BTC
                        </strong>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Recent Platform Activity */}
                <section className="adm-card">
                  <div className="adm-card-head">
                    <h2>Recent Platform Activity</h2>
                    <button type="button" className="adm-btn-outline" onClick={() => setTab("activity")}>
                      Full audit log
                    </button>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>User</th>
                          <th>Event</th>
                          <th>Amount</th>
                          <th>Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activities.slice(0, 8).map((a) => (
                          <tr key={a.id}>
                            <td className="tabular-nums" style={{ whiteSpace: "nowrap", color: "rgba(212, 216, 224, 0.76)" }}>
                              {fmtDateTime(a.created_at)}
                            </td>
                            <td>@{userById.get(a.user_id)?.username_display ?? "—"}</td>
                            <td><strong>{a.title}</strong></td>
                            <td className="tabular-nums">{a.amount_display}</td>
                            <td style={{ color: "rgba(212, 216, 224, 0.76)" }}>{a.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {/* ================= LIVE TRAFFIC TAB ================= */}
            {tab === "traffic" && (
              <AdminTrafficPanel stats={trafficStats} onRefresh={loadTraffic} />
            )}

            {/* ================= PAYOUTS TAB ================= */}
            {tab === "payouts" && (
              <>
                <section className="adm-card">
                  <div className="adm-card-head">
                    <div>
                      <h2>Electrum &ldquo;Pay to Many&rdquo; Batch Export ({pendingBtcWithdrawals.length})</h2>
                      <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)", marginTop: 4 }}>
                        Withdrawals are never auto-sent. Paste the lines below into Electrum → Send → Pay to, sign offline, then record the TX hash.
                      </p>
                    </div>
                    {pendingBtcWithdrawals.length > 0 && (
                      <button
                        type="button"
                        className="adm-btn-dark"
                        onClick={async () => {
                          await navigator.clipboard.writeText(electrumPayToMany);
                          setCopiedBatch(true);
                          setTimeout(() => setCopiedBatch(false), 2000);
                        }}
                      >
                        {copiedBatch ? "Copied!" : "Copy Electrum batch"}
                      </button>
                    )}
                  </div>
                  {pendingBtcWithdrawals.length > 0 ? (
                    <pre
                      style={{
                        background: "rgba(255, 255, 255, 0.06)",
                        padding: 14,
                        borderRadius: 12,
                        fontSize: 12.5,
                        overflowX: "auto",
                        margin: 0,
                      }}
                    >
                      {electrumPayToMany}
                    </pre>
                  ) : (
                    <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)" }}>No pending BTC withdrawal requests.</p>
                  )}
                </section>

                <section className="adm-card">
                  <div className="adm-card-head">
                    <h2>Withdrawal Requests ({filteredWithdrawals.length})</h2>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {(
                        [
                          ["ALL", "All"],
                          ["PENDING_REVIEW", "Pending"],
                          ["APPROVED_SENT", "Sent"],
                          ["REJECTED", "Rejected"],
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          className={payoutFilter === val ? "adm-btn-dark" : "adm-btn-outline"}
                          onClick={() => setPayoutFilter(val)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredWithdrawals.length === 0 ? (
                    <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)" }}>No withdrawals match this filter.</p>
                  ) : (
                    <div style={{ display: "grid", gap: 12 }}>
                      {filteredWithdrawals.map((w) => (
                        <div
                          key={w.id}
                          style={{
                            border: "1px solid rgba(228, 231, 238, 0.16)",
                            borderRadius: 14,
                            padding: 16,
                            display: "grid",
                            gap: 10,
                          }}
                        >
                          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
                            <div>
                              <strong>
                                @{userById.get(w.user_id)?.username_display ?? "—"} ·{" "}
                                {w.kind === "WITHDRAW_BTC"
                                  ? `${fmtBtc(w.sats)} BTC`
                                  : fmtUsd(w.usd_micro / 1e6)}
                              </strong>
                              <div className="adm-mono" style={{ color: "rgba(212, 216, 224, 0.76)", marginTop: 4 }}>
                                Destination: {w.destination_address} · {fmtDateTime(w.created_at)}
                              </div>
                            </div>
                            <span
                              className={`adm-pill ${
                                w.status === "APPROVED_SENT"
                                  ? "adm-pill-green"
                                  : w.status === "PENDING_REVIEW"
                                    ? "adm-pill-amber"
                                    : "adm-pill-red"
                              }`}
                            >
                              {w.status === "PENDING_REVIEW"
                                ? "Pending review"
                                : w.status === "APPROVED_SENT"
                                  ? "Sent"
                                  : "Rejected · Refunded"}
                            </span>
                          </div>

                          {w.status === "PENDING_REVIEW" ? (
                            <div style={{ display: "grid", gap: 8 }}>
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                                <input
                                  className="adm-input"
                                  placeholder="Electrum TX Hash (after broadcast)"
                                  value={txInputs[w.id] || ""}
                                  onChange={(e) =>
                                    setTxInputs((prev) => ({ ...prev, [w.id]: e.target.value }))
                                  }
                                />
                                <input
                                  className="adm-input"
                                  placeholder="Admin note (optional)"
                                  value={noteInputs[w.id] || ""}
                                  onChange={(e) =>
                                    setNoteInputs((prev) => ({ ...prev, [w.id]: e.target.value }))
                                  }
                                />
                              </div>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                <button
                                  type="button"
                                  className="adm-btn-dark"
                                  disabled={busyId === w.id}
                                  onClick={() => handleReviewWithdrawal(w.id, "APPROVED_SENT")}
                                >
                                  Mark as Sent
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn-danger"
                                  disabled={busyId === w.id}
                                  onClick={() => handleReviewWithdrawal(w.id, "REJECTED")}
                                >
                                  Reject & Refund
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: 12, color: "rgba(212, 216, 224, 0.76)" }}>
                              {w.tx_hash && (
                                <a
                                  href={`https://mempool.space/tx/${w.tx_hash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ textDecoration: "underline", marginRight: 10 }}
                                >
                                  TX: {w.tx_hash.slice(0, 18)}…
                                </a>
                              )}
                              {w.admin_note && <span>Note: {w.admin_note}</span>}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* ================= GIFT BTC TAB ================= */}
            {tab === "gifts" && (
              <div style={{ display: "grid", gap: 18 }}>
                <section className="adm-card">
                  <div className="adm-card-head">
                    <div>
                      <h2>Gift BTC to User</h2>
                      <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)", marginTop: 4 }}>
                        Credit BTC directly to any user&apos;s available balance. Logged permanently in both Admin Audit and User Activity.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleSendBtcGift} style={{ display: "grid", gap: 14, maxWidth: 560 }}>
                    <label style={{ display: "grid", gap: 6, fontSize: 13, color: "rgba(228, 231, 238, 0.86)" }}>
                      <span>Recipient user</span>
                      <select
                        className="adm-select"
                        required
                        value={giftUserId}
                        onChange={(e) => setGiftUserId(e.target.value)}
                      >
                        <option value="">Select user…</option>
                        {profiles.map((u) => (
                          <option key={u.id} value={u.id}>
                            @{u.username_display} — {fmtBtc(u.available_sats)} BTC avail
                          </option>
                        ))}
                      </select>
                    </label>

                    <label style={{ display: "grid", gap: 6, fontSize: 13, color: "rgba(228, 231, 238, 0.86)" }}>
                      <span>BTC gift amount</span>
                      <input
                        className="adm-input"
                        required
                        inputMode="decimal"
                        value={giftBtcStr}
                        onChange={(e) => setGiftBtcStr(e.target.value)}
                        placeholder="0.01"
                      />
                    </label>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {["0.001", "0.005", "0.01", "0.05", "0.1", "0.5", "1"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={giftBtcStr === preset ? "adm-btn-dark" : "adm-btn-outline"}
                          onClick={() => setGiftBtcStr(preset)}
                        >
                          {preset} BTC
                        </button>
                      ))}
                    </div>

                    {btcSpot > 0 && Number(giftBtcStr.replace(",", ".")) > 0 && (
                      <div style={{ fontSize: 13, color: "#6ee7b7" }} className="tabular-nums">
                        Estimated value: ≈ {fmtUsd(Number(giftBtcStr.replace(",", ".")) * btcSpot)}
                      </div>
                    )}

                    <label style={{ display: "grid", gap: 6, fontSize: 13, color: "rgba(228, 231, 238, 0.86)" }}>
                      <span>Gift note (visible to user)</span>
                      <input
                        className="adm-input"
                        value={giftNote}
                        onChange={(e) => setGiftNote(e.target.value)}
                        placeholder="e.g. 81LB VIP Welcome Gift"
                      />
                    </label>

                    <div>
                      <button type="submit" className="adm-btn-dark" disabled={giftBusy} style={{ padding: "11px 22px" }}>
                        {giftBusy ? "Sending BTC Gift…" : "Send BTC Gift"}
                      </button>
                    </div>
                  </form>
                </section>

                <section className="adm-card">
                  <div className="adm-card-head">
                    <h2>Recent BTC Gifts Sent</h2>
                  </div>
                  {activities.filter((a) => a.event_type === "BTC_GIFT").length === 0 ? (
                    <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.74)" }}>No BTC gifts sent yet.</p>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Recipient</th>
                            <th>Amount</th>
                            <th>Note</th>
                          </tr>
                        </thead>
                        <tbody className="tabular-nums">
                          {activities
                            .filter((a) => a.event_type === "BTC_GIFT")
                            .map((g) => (
                              <tr key={g.id}>
                                <td style={{ whiteSpace: "nowrap", color: "rgba(212, 216, 224, 0.76)" }}>
                                  {fmtDateTime(g.created_at)}
                                </td>
                                <td><strong>@{userById.get(g.user_id)?.username_display ?? "—"}</strong></td>
                                <td style={{ color: "#6ee7b7" }}><strong>{g.amount_display}</strong></td>
                                <td style={{ color: "rgba(212, 216, 224, 0.78)" }}>{g.detail}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ================= USERS TAB ================= */}
            {tab === "users" && (
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2>Users & Balances ({filteredUsers.length})</h2>
                  <input
                    className="adm-input"
                    style={{ minWidth: 260 }}
                    placeholder="Search username, referral code, or bc1q…"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>Deposit Address</th>
                        <th>Available BTC</th>
                        <th>Locked BTC</th>
                        <th>USD Yield</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {filteredUsers.map((u) => {
                        const depAddr = addrByUser.get(u.id);
                        return (
                          <tr key={u.id}>
                            <td>
                              <strong>@{u.username_display}</strong>
                              <div style={{ fontSize: 11, color: "rgba(212, 216, 224, 0.76)" }}>
                                Joined: {fmtDate(u.created_at)}
                              </div>
                            </td>
                            <td>
                              <span
                                className={`adm-pill ${
                                  u.role === "ADMIN" ? "adm-pill-amber" : "adm-pill-gray"
                                }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="adm-mono">
                              {depAddr ? (
                                <span title={depAddr.address}>
                                  {depAddr.address.slice(0, 14)}… ({depAddr.derivation_path})
                                </span>
                              ) : (
                                <span style={{ color: "#9ca3af" }}>Unassigned</span>
                              )}
                            </td>
                            <td><strong>{fmtBtc(u.available_sats)}</strong></td>
                            <td>{fmtBtc(u.locked_sats)}</td>
                            <td>{fmtUsd(u.settled_usd_micro / 1e6)}</td>
                            <td>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  type="button"
                                  className="adm-btn-dark"
                                  onClick={() => {
                                    setGiftUserId(u.id);
                                    setTab("gifts");
                                  }}
                                >
                                  Gift BTC
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn-outline"
                                  onClick={() => {
                                    setAdjUser(u);
                                    setAdjAsset("BTC");
                                    setAdjSign(1);
                                    setAdjAmount("");
                                    setAdjReason("");
                                  }}
                                >
                                  Adjust
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn-outline"
                                  onClick={() => {
                                    setActivityUserFilter(u.id);
                                    setTab("activity");
                                  }}
                                >
                                  Log
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ================= DEPOSITS TAB ================= */}
            {tab === "deposits" && (
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2>On-Chain BTC Deposits ({deposits.length})</h2>
                </div>
                {deposits.length === 0 ? (
                  <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)" }}>No on-chain deposits recorded yet.</p>
                ) : (
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>User</th>
                          <th>Amount</th>
                          <th>Address</th>
                          <th>TX Hash</th>
                          <th>Conf</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody className="tabular-nums">
                        {deposits.map((d) => (
                          <tr key={d.id}>
                            <td style={{ whiteSpace: "nowrap", color: "rgba(212, 216, 224, 0.76)" }}>
                              {fmtDateTime(d.created_at)}
                            </td>
                            <td>@{userById.get(d.user_id)?.username_display ?? "—"}</td>
                            <td><strong>+{fmtBtc(d.sats)} BTC</strong></td>
                            <td className="adm-mono">{d.address.slice(0, 14)}…</td>
                            <td className="adm-mono">
                              <a
                                href={`https://mempool.space/tx/${d.tx_hash}`}
                                target="_blank"
                                rel="noreferrer"
                                style={{ textDecoration: "underline" }}
                              >
                                {d.tx_hash.slice(0, 14)}… (#{d.vout})
                              </a>
                            </td>
                            <td>{d.confirmations}/{d.required_confirmations}</td>
                            <td>
                              <span
                                className={`adm-pill ${
                                  d.status === "CONFIRMED" ? "adm-pill-green" : "adm-pill-amber"
                                }`}
                              >
                                {d.status === "CONFIRMED" ? "Confirmed" : "Pending"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* ================= POSITIONS & PLANS TAB ================= */}
            {tab === "positions" && (
              <>
                <section className="adm-card">
                  <div className="adm-card-head">
                    <div>
                      <h2>81LB Pool Capacity Control (Live DB)</h2>
                      <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)", marginTop: 4 }}>
                        The public &ldquo;Pool capacity overview&rdquo; is calculated directly from this institutional base + active user locked positions ({fmtBtc(poolUserLockedSats)} BTC).
                      </p>
                    </div>
                  </div>
                  <form
                    onSubmit={handleSavePoolCapacity}
                    style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}
                  >
                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "rgba(212, 216, 224, 0.76)", marginBottom: 4 }}>
                        Institutional / Base Allocation (BTC)
                      </label>
                      <input
                        className="adm-input"
                        style={{ width: 180 }}
                        value={poolBaseBtc}
                        onChange={(e) => setPoolBaseBtc(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: 12, color: "rgba(212, 216, 224, 0.76)", marginBottom: 4 }}>
                        Total Pool Limit (BTC)
                      </label>
                      <input
                        className="adm-input"
                        style={{ width: 180 }}
                        value={poolLimitBtc}
                        onChange={(e) => setPoolLimitBtc(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="adm-btn-dark">
                      Update pool capacity
                    </button>
                  </form>
                </section>

                <section className="adm-card">
                  <div className="adm-card-head">
                    <h2>Term Plan Parameters (Live Edit)</h2>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Plan</th>
                          <th>Duration</th>
                          <th>Base Rate (%)</th>
                          <th>Internal Spread ($ / BTC)</th>
                          <th>Active</th>
                          <th>Save</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plans.map((pl) => {
                          const d = planDrafts[pl.code];
                          if (!d) return null;
                          return (
                            <tr key={pl.code}>
                              <td><strong>{pl.name_en}</strong></td>
                              <td>{pl.months} mo</td>
                              <td>
                                <input
                                  className="adm-input"
                                  style={{ width: 90 }}
                                  value={d.ratePct}
                                  onChange={(e) =>
                                    setPlanDrafts((prev) => ({
                                      ...prev,
                                      [pl.code]: { ...prev[pl.code], ratePct: e.target.value },
                                    }))
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  className="adm-input"
                                  style={{ width: 110 }}
                                  value={d.spreadUsd}
                                  onChange={(e) =>
                                    setPlanDrafts((prev) => ({
                                      ...prev,
                                      [pl.code]: { ...prev[pl.code], spreadUsd: e.target.value },
                                    }))
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={d.active}
                                  onChange={(e) =>
                                    setPlanDrafts((prev) => ({
                                      ...prev,
                                      [pl.code]: { ...prev[pl.code], active: e.target.checked },
                                    }))
                                  }
                                />
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="adm-btn-dark"
                                  onClick={() => handleSavePlan(pl.code)}
                                >
                                  Save
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="adm-card">
                  <div className="adm-card-head">
                    <h2>All Locked Bitcoin Positions ({positions.length})</h2>
                    <button type="button" className="adm-btn-outline" onClick={handleSettleAllDue}>
                      Settle due positions
                    </button>
                  </div>
                  {positions.length === 0 ? (
                    <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.76)" }}>No positions opened yet.</p>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead>
                          <tr>
                            <th>User</th>
                            <th>Plan</th>
                            <th>Principal (BTC)</th>
                            <th>Rate</th>
                            <th>Projected USD</th>
                            <th>Maturity</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody className="tabular-nums">
                          {positions.map((pos) => (
                            <tr key={pos.id}>
                              <td>@{userById.get(pos.user_id)?.username_display ?? "—"}</td>
                              <td><strong>{pos.plan_code}</strong></td>
                              <td>{fmtBtc(pos.principal_sats)} BTC</td>
                              <td>+{(pos.effective_rate_bps / 100).toFixed(2)}%</td>
                              <td>{fmtUsd(pos.projected_earnings_usd_micro / 1e6)}</td>
                              <td>{fmtDate(pos.matures_at)}</td>
                              <td>
                                <span
                                  className={`adm-pill ${
                                    pos.status === "ACTIVE" ? "adm-pill-green" : "adm-pill-gray"
                                  }`}
                                >
                                  {pos.status === "ACTIVE" ? "Active" : "Matured"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}

            {/* ================= SUPPORT CHATS TAB ================= */}
            {tab === "support" && (
              <AdminSupportInbox
                usernameById={usernameById}
                onUnreadCountChange={setSupportUnread}
              />
            )}

            {/* ================= ACTIVITY & AUDIT TAB ================= */}
            {tab === "activity" && (
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2>Audit & Activity Log ({filteredActivities.length})</h2>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <select
                      className="adm-select"
                      value={activityUserFilter}
                      onChange={(e) => setActivityUserFilter(e.target.value)}
                    >
                      <option value="">All users</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          @{p.username_display}
                        </option>
                      ))}
                    </select>
                    <input
                      className="adm-input"
                      placeholder="Search event or detail…"
                      value={activitySearch}
                      onChange={(e) => setActivitySearch(e.target.value)}
                    />
                  </div>
                </div>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>User</th>
                        <th>Type</th>
                        <th>Title</th>
                        <th>Amount</th>
                        <th>Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredActivities.map((a) => (
                        <tr key={a.id}>
                          <td className="tabular-nums" style={{ whiteSpace: "nowrap", color: "rgba(212, 216, 224, 0.76)" }}>
                            {fmtDateTime(a.created_at)}
                          </td>
                          <td>@{userById.get(a.user_id)?.username_display ?? "—"}</td>
                          <td className="adm-mono">{a.event_type}</td>
                          <td><strong>{a.title}</strong></td>
                          <td className="tabular-nums">{a.amount_display}</td>
                          <td style={{ color: "rgba(212, 216, 224, 0.76)" }}>{a.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </main>
        </div>
      )}

      {/* Manual Balance Adjustment Modal */}
      {adjUser && (
        <div
          className="sk-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdjUser(null);
          }}
        >
          <div className="sk-modal">
            <div className="sk-between">
              <h2>Balance Adjustment · @{adjUser.username_display}</h2>
              <button type="button" className="sk-close" onClick={() => setAdjUser(null)}>
                ×
              </button>
            </div>
            <p>
              Every adjustment is recorded as an immutable audit log entry; past transactions are never deleted.
            </p>
            <form onSubmit={handleBalanceAdjustment}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <label>
                  Asset
                  <select
                    className="adm-select"
                    style={{ width: "100%", marginTop: 4 }}
                    value={adjAsset}
                    onChange={(e) => setAdjAsset(e.target.value as "BTC" | "USD")}
                  >
                    <option value="BTC">BTC (Available)</option>
                    <option value="USD">USD (Yield)</option>
                  </select>
                </label>
                <label>
                  Direction
                  <select
                    className="adm-select"
                    style={{ width: "100%", marginTop: 4 }}
                    value={adjSign}
                    onChange={(e) => setAdjSign(Number(e.target.value) as 1 | -1)}
                  >
                    <option value={1}>Credit (+)</option>
                    <option value={-1}>Debit (-)</option>
                  </select>
                </label>
              </div>
              <label>
                Amount ({adjAsset})
                <input
                  required
                  inputMode="decimal"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  placeholder={adjAsset === "BTC" ? "0.01" : "50.00"}
                />
              </label>
              <label>
                Required audit reason
                <input
                  required
                  minLength={4}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="e.g. Reconciliation adjustment"
                />
              </label>
              <button type="submit" className="sk-primary" disabled={adjBusy}>
                {adjBusy ? "Saving…" : "Confirm adjustment"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
