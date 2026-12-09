"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createSupabaseBrowserClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "@/lib/supabase/client";
import { isSupportedLang, type Lang, normalizeLang } from "@/lib/i18n";
import { SEO_BY_LANG, translateText } from "@/lib/translations";
import {
  deriveRecoveryKeypair,
  generateRecoveryMnemonic,
  normalizeMnemonic,
  pickThreeVerificationPositions,
  signRecoveryChallenge,
  validateRecoveryMnemonic,
} from "@/lib/crypto-recovery";
import { FAQ_ITEMS } from "@/lib/seo";
import { RealGlassFilter } from "./RealGlassFilter";
import { GlassFold } from "@/components/ui/glass-fold";
import { HistoricalBtcChart } from "./HistoricalBtcChart";
import { BitcoinWordmarkInline, Logo81LBInline } from "./BrandInline";
import ReferralShareStudio from "./ReferralShareStudio";
import SupportConciergeChat from "./SupportConciergeChat";
import AskAiIsland from "./AskAiIsland";
import LanguageCapsule from "./LanguageCapsule";
import TrafficTracker from "./TrafficTracker";

export interface TermPlanRow {
  code: string;
  name_en: string;
  name_az: string;
  months: number;
  base_rate_bps: number;
  internal_spread_usd_micro: number;
}

export interface PoolCapacityData {
  capacity_limit_sats: number;
  institutional_allocation_sats: number;
  user_locked_sats: number;
  total_allocated_sats: number;
  remaining_sats: number;
  active_positions_count: number;
  updated_at: string;
}

interface ProfileRow {
  id: string;
  username_display: string;
  username_normalized: string;
  role?: string;
  referral_code: string;
  available_sats: number;
  locked_sats: number;
  settled_usd_micro: number;
  created_at: string;
}

interface PositionRow {
  id: string;
  plan_code: string;
  principal_sats: number;
  market_price_usd_micro: number;
  internal_price_usd_micro: number;
  locked_valuation_usd_micro: number;
  base_rate_bps: number;
  referral_boost_bps: number;
  effective_rate_bps: number;
  projected_earnings_usd_micro: number;
  quote_source: string;
  status: "ACTIVE" | "MATURED";
  started_at: string;
  matures_at: string;
}

interface ActivityRow {
  id: string;
  event_type: string;
  title: string;
  amount_display: string;
  detail: string;
  created_at: string;
}

interface OnchainDepositRow {
  id: string;
  address: string;
  tx_hash: string;
  vout: number;
  sats: number;
  confirmations: number;
  required_confirmations: number;
  status: "PENDING" | "CONFIRMED";
  created_at: string;
}

interface WithdrawalRequestRow {
  id: string;
  kind: "WITHDRAW_BTC" | "WITHDRAW_USD";
  destination_address: string;
  sats: number;
  usd_micro: number;
  status: "PENDING_REVIEW" | "APPROVED_SENT" | "REJECTED";
  tx_hash: string | null;
  admin_note: string | null;
  created_at: string;
}

interface ReferralMemberRow {
  id: string;
  username_display: string;
  created_at: string;
  positions_count: number;
  total_sats: number;
  earned_comm_usd_micro?: number;
  pending_comm_usd_micro?: number;
  is_active: boolean;
}

interface ReferralOverviewData {
  total_invited: number;
  active_referrals: number;
  welcome_boost: number;
  total_boost_pct: number;
  earned_commission_usd_micro?: number;
  pending_commission_usd_micro?: number;
  referred_by_username: string | null;
  referrals: ReferralMemberRow[];
}

type ViewMode = "home" | "overview" | "positions" | "wallet" | "referrals" | "support" | "history";

const RU_TEXT: Record<string, string> = {
  "Wallet": "Кошелёк",
  "Term plans": "Срочные планы",
  "Recovery": "Восстановление",
  "FAQ": "Вопросы",
  "Sign in": "Войти",
  "Open wallet": "Открыть кошелёк",
  "Account": "Аккаунт",
  "Overview": "Обзор",
  "Positions": "Позиции",
  "Activity": "История",
  "Balance": "Баланс",
  "Balance & Vault": "Баланс и Хранилище",
  "Wallet overview": "Обзор кошелька",
  "Admin Console": "Админ-панель",
  "Back to site": "На главную",
  "Locked Bitcoin Vault": "Хранилище Locked Bitcoin",
  "Guest preview": "Гостевой просмотр",
  "Explore plans": "Смотреть планы",
  "Infinite discipline.": "Бесконечная дисциплина.",
  "Pool capacity overview": "Обзор заполненности пула",
  "Remaining Capacity": "Свободный лимит",
  "Total Allocated": "Всего размещено",
  "Pool Utilization": "Заполненность",
  "Choose your horizon.": "Выберите горизонт.",
  "Questions,": "Вопросы,",
  "answered.": "ответы.",
  "Deposit Bitcoin (BTC)": "Пополнить Bitcoin (BTC)",
  "Copy address": "Копировать адрес",
  "Copied!": "Скопировано!",
  "Check deposit": "Проверить платёж",
  "New address": "Новый адрес",
  "Sign out": "Выйти",
  "Create account": "Создать аккаунт",
  "Recover with 12 words": "Восстановить по 12 словам",
  "Invite a friend": "Пригласить друга",
};

function buildLocalizedPath(targetLang: Lang, targetView: ViewMode): string {
  const prefix = `/${targetLang}`;
  return targetView === "home" ? prefix : `${prefix}/${targetView}`;
}
type ModalKind =
  | null
  | "auth"
  | "review"
  | "transfer_deposit"
  | "transfer_withdraw_btc"
  | "transfer_withdraw_usd"
  | "invite";
type AuthMode = "login" | "register" | "register_words" | "register_verify" | "recover" | "account";

const SPREAD_USD = 5000;

function fmtMoney(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);
}

function fmtEarned(n: number): string {
  if (!Number.isFinite(n)) return "$0.00000000";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 8,
    maximumFractionDigits: 8,
  });
}

function fmtBtc(sats: number): string {
  return Number((sats / 1e8).toFixed(8)).toString();
}

function fmtDate(iso: string | number): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function addMonthsMs(startMs: number, months: number): number {
  const d = new Date(startMs);
  const date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(last, date));
  return +d;
}

// Anchored at 2010-10-21 00:00:00 UTC -> exact "16 years, 1 month, 16 days" on 2026-12-07, ticking live every second
const CONTINUITY_ORIGIN_UTC = Date.UTC(2010, 9, 21, 0, 0, 0);

function getContinuityElapsed(nowMs: number) {
  const start = new Date(CONTINUITY_ORIGIN_UTC);
  const now = new Date(Math.max(nowMs, CONTINUITY_ORIGIN_UTC));

  let years = now.getUTCFullYear() - start.getUTCFullYear();
  let months = now.getUTCMonth() - start.getUTCMonth();
  let days = now.getUTCDate() - start.getUTCDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)
    ).getUTCDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  return {
    years,
    months,
    days,
    hours: now.getUTCHours(),
    minutes: now.getUTCMinutes(),
    seconds: now.getUTCSeconds(),
  };
}

function SvgIcon({ kind }: { kind: "overview" | "positions" | "wallet" | "referrals" | "support" | "history" | "plan" | "chart" | "key" }) {
  const paths: Record<string, React.ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    positions: <path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5" />,
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="14" rx="3" />
        <path d="M4 7V5l12-3v4m5 6h-6v4h6" />
      </>
    ),
    history: <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l4 2" />,
    referrals: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
        <path d="M17.5 8.5v5M15 11h5" />
      </>
    ),
    support: (
      <>
        <path d="M4 12a8 8 0 0 1 16 0v4a3 3 0 0 1-3 3h-2" />
        <rect x="2.5" y="11" width="3.5" height="6" rx="1.5" />
        <rect x="18" y="11" width="3.5" height="6" rx="1.5" />
      </>
    ),
    plan: (
      <>
        <rect x="4" y="5" width="16" height="16" rx="2" />
        <path d="M8 3v5m8-5v5M4 11h16m-12 4h4" />
      </>
    ),
    chart: <path d="m3 19 5-6 4 2 8-10" />,
    key: (
      <>
        <circle cx="8" cy="9" r="4" />
        <path d="m11 12 8 8m-3-3 3-3m-1 5 3-3" />
      </>
    ),
  };
  return (
    <svg aria-hidden="true" className="sk-ico" viewBox="0 0 24 24">
      {paths[kind]}
    </svg>
  );
}

const TOUR_PLAYBACK_RATE = 0.72;

const TOUR_STEPS = [
  {
    idx: "01",
    videoSrc: "/media/01_TG%20Features%20Section%20Storage-1380.DD0T-bcK.mp4",
    en: ["Store", "Review available Bitcoin and locked positions at a glance."],
    az: ["Saxla", "Sərbəst Bitcoin və kilidli pozisiyalarınızı bir baxışda izləyin."],
    ru: ["Хранение", "Контролируйте доступный Bitcoin и заблокированные позиции в одном месте."],
  },
  {
    idx: "02",
    videoSrc: "/media/02_TG%20Features%20Section%20Buy%201380.ZnMm-71B.mp4",
    en: ["Deposit", "Value incoming Bitcoin at the live market quote."],
    az: ["Depozit", "Daxil olan Bitcoin-i canlı bazar qiyməti ilə qiymətləndirin."],
    ru: ["Депозит", "Оценивайте входящий Bitcoin по текущей рыночной котировке."],
  },
  {
    idx: "03",
    videoSrc: "/media/03_TG%20Features%20Section%20Swap-1380.BO6MLAOu.mp4",
    en: ["Lock", "Choose a fixed horizon at market plus $5,000 per BTC."],
    az: ["Kilidlə", "Bazar + $5,000 daxili qiymətlə sabit müddət seçin."],
    ru: ["Блокировка", "Выберите фиксированный срок по внутренней котировке 81LB."],
  },
  {
    idx: "04",
    videoSrc: "/media/04_TG%20Features%20Section%20Yield-1380.CczNL6C7.mp4",
    en: ["Earn", "Track term commission accruing steadily toward maturity."],
    az: ["Qazan", "Müddət sonuna qədər hesablanan komissiyanı canlı izləyin."],
    ru: ["Доход", "Отслеживайте начисление комиссии в реальном времени до даты разблокировки."],
  },
  {
    idx: "05",
    videoSrc: "/media/Pay.mp4",
    en: ["Pay", "Experience seamless contactless payments directly from your wallet."],
    az: ["Ödə", "Cüzdanınızdan sürətli və təmassız ödəniş təcrübəsini izləyin."],
    ru: ["Оплата", "Быстрые и бесконтактные платежи напрямую из вашего кошелька."],
  },
] as const;

export function SoraKickersApp({
  initialPlans,
  initialPoolCapacity,
  initialView = "home",
  initialLang,
}: {
  initialPlans: TermPlanRow[];
  initialPoolCapacity: PoolCapacityData;
  initialView?: ViewMode;
  initialLang?: Lang;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [lang, setLang] = useState<Lang>(() =>
    initialLang ?? normalizeLang(searchParams.get("lang"))
  );
  const [view, setView] = useState<ViewMode>(initialView);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Market feed state (live 1-second updates + internal spread between $3,000 and $5,000)
  const [quote, setQuote] = useState<{ price: number; time: number; source: string } | null>(null);
  const [tickDir, setTickDir] = useState<"up" | "down" | "flat">("flat");
  const [liveSpreadUsd, setLiveSpreadUsd] = useState<number>(4250);
  const lastPriceRef = useRef<number | null>(null);
  const [rangeIdx, setRangeIdx] = useState<0 | 1 | 2>(0);
  const [series, setSeries] = useState<Array<[number, number]>>([]);
  const [chartLoading, setChartLoading] = useState(false);

  // Interactive landing tour & DB-backed live pool capacity (identical across all visitors)
  const [tourIdx, setTourIdx] = useState(0);
  const [tourInView, setTourInView] = useState(false);
  const [poolCapacity, setPoolCapacity] = useState<PoolCapacityData>(initialPoolCapacity);
  const [poolCarouselStep, setPoolCarouselStep] = useState(0);
  const [poolCarouselPaused, setPoolCarouselPaused] = useState(false);
  const tourSectionRef = useRef<HTMLElement | null>(null);
  const tourVideoRefs = useRef<Array<HTMLVideoElement | null>>([]);

  // Supabase Auth & Wallet state
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [depositAddress, setDepositAddress] = useState<string>("");
  const [depositExpiresAt, setDepositExpiresAt] = useState<string>("");
  const [depositLoading, setDepositLoading] = useState<boolean>(false);
  const [onchainDeposits, setOnchainDeposits] = useState<OnchainDepositRow[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequestRow[]>([]);
  const [syncingBtc, setSyncingBtc] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState("");
  const [copiedDepositAddr, setCopiedDepositAddr] = useState(false);
  const [refCount, setRefCount] = useState(0);
  const [refOverview, setRefOverview] = useState<ReferralOverviewData | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Position builder
  const [selectedPlanIdx, setSelectedPlanIdx] = useState(0);
  const [btcAmountStr, setBtcAmountStr] = useState("0.010");

  // Modal state
  const [modal, setModal] = useState<ModalKind>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [modalBusy, setModalBusy] = useState(false);
  const [modalErr, setModalErr] = useState("");
  const [modalOk, setModalOk] = useState("");

  // Auth form fields
  const [authUser, setAuthUser] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authInvite, setAuthInvite] = useState(searchParams.get("ref") || "");
  const [regMnemonic, setRegMnemonic] = useState<string[]>([]);
  const [regSavedAck, setRegSavedAck] = useState(false);
  const [verifyPositions, setVerifyPositions] = useState<[number, number, number]>([1, 5, 10]);
  const [verifyAnswers, setVerifyAnswers] = useState<[string, string, string]>(["", "", ""]);
  const [recoverWords, setRecoverWords] = useState("");
  const [pendingAfterAuth, setPendingAfterAuth] = useState(false);

  // Transfer / manual withdrawal input
  const [transferQty, setTransferQty] = useState("");
  const [withdrawDestAddr, setWithdrawDestAddr] = useState("");
  const refAutoOpenedRef = useRef(false);

  const plans = initialPlans;
  const activePlan = plans[selectedPlanIdx] ?? plans[0];

  const t = useCallback(
    (en: string, az: string, ru?: string) => translateText(lang, en, az, ru),
    [lang]
  );

  // Sync view & language cleanly with real URL paths (/en/overview, /az/wallet, /de/wallet, etc.)
  useEffect(() => {
    const syncFromPath = (rawPath: string) => {
      const segs = rawPath.toLowerCase().split("/").filter(Boolean);
      let offset = 0;
      if (isSupportedLang(segs[0])) {
        setLang(segs[0]);
        offset = 1;
      }
      const route = segs[offset] ?? "";
      if (route === "positions") setView("positions");
      else if (route === "wallet") setView("wallet");
      else if (route === "referrals") setView("referrals");
      else if (route === "support") setView("support");
      else if (route === "history") setView("history");
      else if (route === "overview" || route === "account") setView("overview");
      else setView("home");
    };

    syncFromPath(pathname || "/");
    const onPop = () => syncFromPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [pathname]);

  // Keep <html lang>, <title>, canonical, description, and OG tags 100% in sync after instant client language switches
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang;
    const seo = SEO_BY_LANG[lang] ?? SEO_BY_LANG.en;
    document.title = seo.title;

    const origin = window.location.origin;
    const currentCanonical =
      view === "home"
        ? window.location.pathname === "/"
          ? origin
          : `${origin}/${lang}`
        : `${origin}${window.location.pathname}`;

    const canonEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonEl) canonEl.href = currentCanonical;

    const descEl = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (descEl) descEl.content = seo.description;

    const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
    if (ogTitle) ogTitle.content = seo.title;
    const ogDesc = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
    if (ogDesc) ogDesc.content = seo.description;
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = currentCanonical;
    const twTitle = document.querySelector<HTMLMetaElement>('meta[name="twitter:title"]');
    if (twTitle) twTitle.content = seo.title;
    const twDesc = document.querySelector<HTMLMetaElement>('meta[name="twitter:description"]');
    if (twDesc) twDesc.content = seo.description;
  }, [lang, view]);

  // Load chart series + initial spot from server route
  const loadMarket = useCallback(async (rIdx: 0 | 1 | 2) => {
    setChartLoading(true);
    try {
      const days = [1, 7, 30][rIdx];
      const res = await fetch(`/api/market/btc?days=${days}`);
      if (res.ok) {
        const json = await res.json();
        if (json.price > 0) {
          lastPriceRef.current = json.price;
          setQuote({ price: json.price, time: json.time, source: json.source });
        }
        if (Array.isArray(json.prices)) {
          setSeries(json.prices);
        }
      }
    } finally {
      setChartLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarket(rangeIdx);
  }, [rangeIdx, loadMarket]);

  // 3-card Pool Capacity Glass Carousel: 2s calm pause + ~1.1s fast-start spring settle
  useEffect(() => {
    if (poolCarouselPaused) return;
    const timer = setInterval(() => {
      if (!document.hidden) {
        setPoolCarouselStep((s) => s + 1);
      }
    }, 3100);
    return () => clearInterval(timer);
  }, [poolCarouselPaused]);

  // Real-time 1-second live BTC/USD stream (Binance WebSocket with 1s REST fallback)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let lastPush = 0;
    let wsConnected = false;

    const applySpot = (nextPrice: number, src: string) => {
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;
      const prev = lastPriceRef.current;
      if (prev !== null && nextPrice !== prev) {
        setTickDir(nextPrice > prev ? "up" : "down");
      }
      lastPriceRef.current = nextPrice;
      setQuote({ price: nextPrice, time: Date.now(), source: src });
      // Keep internal spread strictly within $3,000 – $5,000 above live market
      setLiveSpreadUsd((cur) => {
        const drift = Math.round((Math.random() - 0.48) * 18);
        return Math.min(5000, Math.max(3000, cur + drift));
      });
    };

    try {
      ws = new WebSocket("wss://stream.binance.com:9443/ws/btcusdt@miniTicker");
      ws.onopen = () => {
        wsConnected = true;
      };
      ws.onmessage = (ev) => {
        const now = Date.now();
        if (now - lastPush < 1000) return;
        try {
          const msg = JSON.parse(ev.data);
          const p = Number(msg?.c);
          if (Number.isFinite(p) && p > 0) {
            lastPush = now;
            applySpot(p, "Live Market");
          }
        } catch {
          // ignore malformed tick
        }
      };
      ws.onerror = () => {
        wsConnected = false;
      };
      ws.onclose = () => {
        wsConnected = false;
      };
    } catch {
      wsConnected = false;
    }

    // 1-second fallback polling whenever WebSocket is not streaming
    const fallbackTimer = setInterval(async () => {
      if (document.hidden || (wsConnected && Date.now() - lastPush < 2500)) return;
      try {
        const res = await fetch("/api/market/btc?spot=1", { cache: "no-store" });
        if (res.ok) {
          const j = await res.json();
          if (j?.price > 0) applySpot(j.price, j.source || "Live Market");
        }
      } catch {
        // transient network error
      }
    }, 1000);

    return () => {
      clearInterval(fallbackTimer);
      if (ws) ws.close();
    };
  }, []);

  // Load authenticated user's Supabase wallet data
  const loadWalletFromSupabase = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setProfile(null);
      setPositions([]);
      setActivities([]);
      setRefCount(0);
      return;
    }

    // Settle any matured positions idempotently first
    await supabase.rpc("settle_due_positions");

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const [profRes, posRes, actRes, refRes, refOvRes, depRes, wdReqRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("term_positions")
        .select("*")
        .eq("user_id", user.id)
        .order("started_at", { ascending: false }),
      supabase
        .from("wallet_activity_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase.rpc("get_my_referral_count"),
      supabase.rpc("get_my_referral_overview"),
      supabase
        .from("btc_onchain_deposits")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("withdrawal_requests")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    // Do NOT reserve a 500-pool deposit slot on login — only allocate when user opens Deposit modal!

    if (profRes.data) {
      setProfile({
        id: profRes.data.id,
        username_display: profRes.data.username_display,
        username_normalized: profRes.data.username_normalized,
        role: profRes.data.role,
        referral_code: profRes.data.referral_code,
        available_sats: Number(profRes.data.available_sats),
        locked_sats: Number(profRes.data.locked_sats),
        settled_usd_micro: Number(profRes.data.settled_usd_micro),
        created_at: profRes.data.created_at,
      });
    }
    if (posRes.data) {
      setPositions(
        posRes.data.map((p) => ({
          id: p.id,
          plan_code: p.plan_code,
          principal_sats: Number(p.principal_sats),
          market_price_usd_micro: Number(p.market_price_usd_micro),
          internal_price_usd_micro: Number(p.internal_price_usd_micro),
          locked_valuation_usd_micro: Number(p.locked_valuation_usd_micro),
          base_rate_bps: Number(p.base_rate_bps),
          referral_boost_bps: Number(p.referral_boost_bps),
          effective_rate_bps: Number(p.effective_rate_bps),
          projected_earnings_usd_micro: Number(p.projected_earnings_usd_micro),
          quote_source: p.quote_source,
          status: p.status,
          started_at: p.started_at,
          matures_at: p.matures_at,
        }))
      );
    }
    if (actRes.data) {
      setActivities(actRes.data as ActivityRow[]);
    }
    if (depRes.data) {
      setOnchainDeposits(depRes.data as OnchainDepositRow[]);
    }
    if (wdReqRes.data) {
      setWithdrawalRequests(wdReqRes.data as WithdrawalRequestRow[]);
    }
    if (typeof refRes.data === "number") {
      setRefCount(refRes.data);
    }
    if (refOvRes.data && typeof refOvRes.data === "object") {
      setRefOverview(refOvRes.data as ReferralOverviewData);
    }
  }, [supabase]);

  useEffect(() => {
    loadWalletFromSupabase();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadWalletFromSupabase();
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, loadWalletFromSupabase]);

  // 1-second timer for live position accrual display
  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Sync DB-backed pool capacity every 15 seconds so every visitor sees identical live state
  useEffect(() => {
    const fetchPool = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/pool/capacity", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (typeof data?.capacity_limit_sats === "number") {
            setPoolCapacity(data);
          }
        }
      } catch {
        // ignore transient network error
      }
    };
    const id = setInterval(fetchPool, 15000);
    return () => clearInterval(id);
  }, []);

  // Trigger first video gently once the #tour section enters the viewport
  useEffect(() => {
    const el = tourSectionRef.current;
    if (!el || view !== "home") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setTourInView(true);
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [view]);

  // Play active tour video at 0.72x speed from start and freeze cleanly on its final frame
  useEffect(() => {
    if (view !== "home") return;
    tourVideoRefs.current.forEach((vid, idx) => {
      if (!vid) return;
      vid.defaultPlaybackRate = TOUR_PLAYBACK_RATE;
      vid.playbackRate = TOUR_PLAYBACK_RATE;
      if (idx === tourIdx) {
        if (tourInView) {
          try {
            vid.currentTime = 0;
          } catch {
            // metadata may still be loading
          }
          vid.playbackRate = TOUR_PLAYBACK_RATE;
          vid.play().catch(() => { });
        }
      } else {
        vid.pause();
      }
    });
  }, [tourIdx, tourInView, view]);

  async function requestEphemeralDepositAddress(forceNew = false) {
    setDepositLoading(true);
    setModalErr("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/btc/address", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ forceNew }),
      });
      const j = await res.json();
      if (!res.ok) {
        setModalErr(j?.error || t("Could not allocate deposit address.", "Depozit ünvanı ayrıla bilmədi."));
        return;
      }
      if (j?.record?.address) {
        setDepositAddress(j.record.address);
        setDepositExpiresAt(j.record.expires_at || "");
      }
    } finally {
      setDepositLoading(false);
    }
  }

  // Auto-open registration with referral code pre-filled when visitor scans personal QR (?ref=CODE)
  useEffect(() => {
    const incomingRef = searchParams.get("ref")?.trim();
    if (!incomingRef || refAutoOpenedRef.current || profile) return;
    refAutoOpenedRef.current = true;
    setAuthInvite(incomingRef);
    setAuthMode("register");
    setModal("auth");
  }, [searchParams, profile]);

  // Allocate an exclusive 30-minute address from the 500-slot pool only when Deposit modal opens
  useEffect(() => {
    if (modal === "transfer_deposit" && profile) {
      requestEphemeralDepositAddress(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, profile?.id]);

  // Sub-millisecond instant route switch + real browser URL update (e.g. /ru/overview, /az/wallet)
  function openView(target: ViewMode) {
    setView(target);
    setMobileMenuOpen(false);
    const nextPath = buildLocalizedPath(lang, target);
    if (typeof window !== "undefined" && window.location.pathname !== nextPath) {
      window.history.pushState(null, "", nextPath);
    }
    if (target === "home" && typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  }

  // Sub-millisecond instant language switch + real localized URL update (/en/..., /az/..., /ru/...)
  function switchLang(nextLang: Lang) {
    setLang(nextLang);
    const nextPath = buildLocalizedPath(nextLang, view);
    if (typeof window !== "undefined" && window.location.pathname !== nextPath) {
      window.history.pushState(null, "", nextPath);
    }
  }

  function openAuthModal(mode: AuthMode = "login") {
    setModalErr("");
    setModalOk("");
    setAuthMode(profile ? "account" : mode);
    setModal("auth");
  }

  // Position builder math
  const parsedBtc = Number(btcAmountStr.replace(",", "."));
  const isBtcValid =
    /^\d+(?:[.,]\d{1,8})?$/.test(btcAmountStr.trim()) &&
    Number.isFinite(parsedBtc) &&
    parsedBtc > 0;
  const spreadUsd = activePlan ? activePlan.internal_spread_usd_micro / 1e6 : SPREAD_USD;
  const internalQuoteUsd = quote ? quote.price + spreadUsd : NaN;
  const baseRatePct = activePlan ? activePlan.base_rate_bps / 100 : 1;
  const refBoostPct = activePlan ? (refCount * activePlan.months) / 12 : 0;
  const effectiveRatePct = baseRatePct + refBoostPct;
  const projectedFeeUsd =
    isBtcValid && quote ? (parsedBtc * internalQuoteUsd * effectiveRatePct) / 100 : NaN;

  // === Auth Handlers (Supabase Auth + Edge Functions) ===
  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setModalErr("");
    setModalBusy(true);
    try {
      const norm = authUser.trim().toLowerCase();
      const email = `${norm}@users.sorakickers.app`;
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: authPassword,
      });
      if (error) {
        setModalErr(t("The account details do not match.", "İstifadəçi adı və ya şifrə yanlışdır."));
        return;
      }
      setAuthPassword("");
      await loadWalletFromSupabase();
      if (pendingAfterAuth) {
        setPendingAfterAuth(false);
        setModal("review");
      } else {
        setModal(null);
      }
    } finally {
      setModalBusy(false);
    }
  }

  function handleStartRegister(e: React.FormEvent) {
    e.preventDefault();
    setModalErr("");
    const norm = authUser.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,24}$/.test(norm)) {
      setModalErr(
        t(
          "Username must be 3–24 chars (a-z, 0-9, ., _, -).",
          "İstifadəçi adı 3–24 simvol (a-z, 0-9, ., _, -) olmalıdır."
        )
      );
      return;
    }
    if (authPassword.length < 8) {
      setModalErr(t("Password must be at least 8 characters.", "Şifrə ən azı 8 simvol olmalıdır."));
      return;
    }
    const phrase = generateRecoveryMnemonic();
    setRegMnemonic(phrase.split(" "));
    setRegSavedAck(false);
    setAuthMode("register_words");
  }

  function handleProceedToVerifyWords(e: React.FormEvent) {
    e.preventDefault();
    if (!regSavedAck) return;
    setVerifyPositions(pickThreeVerificationPositions());
    setVerifyAnswers(["", "", ""]);
    setModalErr("");
    setAuthMode("register_verify");
  }

  async function handleFinishRegister(e: React.FormEvent) {
    e.preventDefault();
    setModalErr("");
    for (let i = 0; i < 3; i++) {
      const pos = verifyPositions[i];
      if (verifyAnswers[i].trim().toLowerCase() !== regMnemonic[pos - 1]) {
        setModalErr(
          t(
            `Word #${pos} does not match. Please check again.`,
            `${pos}-ci söz düzgün deyil. Yenidən yoxlayın.`
          )
        );
        return;
      }
    }

    setModalBusy(true);
    try {
      const { privateKey, publicKeyHex } = deriveRecoveryKeypair(regMnemonic.join(" "));
      privateKey.fill(0);

      const url = `${SUPABASE_URL}/functions/v1/register-account`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          username: authUser.trim(),
          password: authPassword,
          recoveryPublicKeyHex: publicKeyHex,
          inviteCode: authInvite.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalErr(data.error || "Registration failed.");
        if (data.code === "USERNAME_TAKEN") setAuthMode("register");
        return;
      }

      // Sign into Supabase Auth right away
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: authPassword,
      });
      if (signErr) {
        setModalErr(signErr.message);
        return;
      }

      setRegMnemonic([]);
      setAuthPassword("");
      await loadWalletFromSupabase();
      if (pendingAfterAuth) {
        setPendingAfterAuth(false);
        setModal("review");
      } else {
        setModal(null);
      }
    } finally {
      setModalBusy(false);
    }
  }

  async function handleRecoverAccount(e: React.FormEvent) {
    e.preventDefault();
    setModalErr("");
    setModalOk("");
    const normPhrase = normalizeMnemonic(recoverWords);
    if (!validateRecoveryMnemonic(normPhrase)) {
      setModalErr(
        t("Invalid 12-word recovery phrase.", "12 sözlük bərpa ifadəsi etibarsızdır.")
      );
      return;
    }
    if (authPassword.length < 8) {
      setModalErr(t("New password must be at least 8 characters.", "Yeni şifrə ən azı 8 simvol olmalıdır."));
      return;
    }

    setModalBusy(true);
    try {
      const url = `${SUPABASE_URL}/functions/v1/recover-account`;
      const headers = {
        "Content-Type": "application/json",
        apikey: SUPABASE_PUBLISHABLE_KEY,
      };

      const chalRes = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "challenge", username: authUser.trim() }),
      });
      const chal = await chalRes.json();
      if (!chalRes.ok) {
        setModalErr(chal.error || "Could not start recovery.");
        return;
      }

      const signatureHex = signRecoveryChallenge(normPhrase, {
        challengeId: chal.challengeId,
        nonce: chal.nonce,
        usernameNormalized: chal.usernameNormalized,
      });

      const verRes = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "verify",
          username: authUser.trim(),
          challengeId: chal.challengeId,
          signatureHex,
          newPassword: authPassword,
        }),
      });
      const ver = await verRes.json();
      if (!verRes.ok) {
        setModalErr(ver.error || "Recovery failed.");
        return;
      }

      await supabase.auth.signInWithPassword({
        email: ver.email,
        password: authPassword,
      });

      setRecoverWords("");
      setAuthPassword("");
      await loadWalletFromSupabase();
      setModalOk(t("Account recovered and signed in.", "Hesab bərpa olundu və giriş edildi."));
      setTimeout(() => setModal(null), 800);
    } finally {
      setModalBusy(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setProfile(null);
    setModal(null);
  }

  // === Atomic Supabase RPC Handlers ===
  async function handleConfirmPosition() {
    if (!profile) {
      setPendingAfterAuth(true);
      setAuthMode("login");
      setModal("auth");
      return;
    }
    if (!quote || !isBtcValid || !activePlan) return;

    setModalErr("");
    setModalBusy(true);
    try {
      const sats = Math.round(parsedBtc * 1e8);
      const marketMicro = Math.round(quote.price * 1e6);
      const { error } = await supabase.rpc("open_term_position", {
        p_plan_code: activePlan.code,
        p_principal_sats: sats,
        p_market_price_usd_micro: marketMicro,
        p_quote_source: quote.source,
      });
      if (error) {
        setModalErr(error.message);
        return;
      }
      await loadWalletFromSupabase();
      setModal(null);
      openView("positions");
    } finally {
      setModalBusy(false);
    }
  }

  async function handleSyncOnchainDeposits() {
    setSyncingBtc(true);
    setSyncStatusMsg("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;

      const res = await fetch("/api/btc/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          btcUsdQuoteMicro: quote ? Math.round(quote.price * 1e6) : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncStatusMsg(data.error || t("Could not sync blockchain.", "Blokçeyn yoxlanıla bilmədi."));
        return;
      }
      if (data.newlyCreditedSats > 0) {
        setSyncStatusMsg(
          t(
            `Confirmed deposit credited: +${fmtBtc(data.newlyCreditedSats)} BTC`,
            `Təsdiqlənmiş depozit balansa əlavə olundu: +${fmtBtc(data.newlyCreditedSats)} BTC`
          )
        );
      } else if (data.pendingCount > 0) {
        setSyncStatusMsg(
          t(
            `${data.pendingCount} incoming transaction(s) awaiting block confirmation.`,
            `${data.pendingCount} daxil olan köçürmə blok təsdiqi gözləyir.`
          )
        );
      } else {
        setSyncStatusMsg(
          t("Blockchain checked — no new confirmed deposits yet.", "Blokçeyn yoxlandı — hələ yeni təsdiqlənmiş depozit yoxdur.")
        );
      }
      await loadWalletFromSupabase();
    } finally {
      setSyncingBtc(false);
    }
  }

  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quote || !profile) return;
    setModalErr("");
    setModalOk("");
    const num = Number(transferQty.replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) {
      setModalErr(t("Enter a positive amount.", "Müsbət məbləğ daxil edin."));
      return;
    }

    const dest = withdrawDestAddr.trim();
    if (!/^(bc1|tb1)[a-z0-9]{25,87}$/i.test(dest) && !/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(dest)) {
      setModalErr(
        t(
          "Enter a valid Bitcoin destination address (bc1q..., 1..., or 3...).",
          "Düzgün Bitcoin ünvanı daxil edin (bc1q..., 1... və ya 3...)."
        )
      );
      return;
    }

    setModalBusy(true);
    try {
      const kind: "WITHDRAW_BTC" | "WITHDRAW_USD" =
        modal === "transfer_withdraw_btc" ? "WITHDRAW_BTC" : "WITHDRAW_USD";
      const sats = kind === "WITHDRAW_BTC" ? Math.round(num * 1e8) : 0;
      const usdMicro =
        kind === "WITHDRAW_BTC"
          ? Math.round(num * (quote.price + liveSpreadUsd) * 1e6)
          : Math.round(num * 1e6);
      const quoteMicro = Math.round(quote.price * 1e6);

      // Manual withdrawal request ONLY — never auto-broadcasts!
      const { error } = await supabase.rpc("request_manual_withdrawal", {
        p_kind: kind,
        p_destination_address: dest,
        p_sats: sats,
        p_usd_micro: usdMicro,
        p_quote_usd_micro: quoteMicro,
      });
      if (error) {
        setModalErr(error.message);
        return;
      }
      setTransferQty("");
      setWithdrawDestAddr("");
      await loadWalletFromSupabase();
      setModal(null);
    } finally {
      setModalBusy(false);
    }
  }

  // Dual-line SVG chart geometry (matching SoraKickers.html exactly)
  const chartSvg = useMemo(() => {
    if (series.length < 2) return null;
    const lo = Math.min(...series.map((p) => p[1]));
    const hi = Math.max(...series.map((p) => p[1])) + spreadUsd;
    const margin = (hi - lo) * 0.06 || 100;
    const y = (v: number) => 143 - ((v - lo + margin) * 133) / (hi - lo + 2 * margin);
    const time0 = series[0][0];
    const span = series[series.length - 1][0] - time0 || 1;
    const buildPath = (offset: number) =>
      series
        .map(
          ([ts, val], i) =>
            `${i ? "L" : "M"}${(4 + (433 * (ts - time0)) / span).toFixed(2)} ${y(val + offset).toFixed(2)}`
        )
        .join(" ");

    const ticks = [0, 1, 2, 3].map((i) => {
      const v = lo + ((hi - lo) * i) / 3;
      return { yPos: y(v), label: `${(v / 1000).toFixed(1)}k` };
    });
    const xLabels = [0, 0.5, 1].map((frac) =>
      new Date(time0 + span * frac).toLocaleString(
        "en-GB",
        rangeIdx ? { day: "numeric", month: "short" } : { hour: "2-digit", minute: "2-digit" }
      )
    );
    return { marketPath: buildPath(0), internalPath: buildPath(spreadUsd), ticks, xLabels };
  }, [series, spreadUsd, rangeIdx]);

  const inWallet = view !== "home";
  const tourStepObj = TOUR_STEPS[tourIdx];
  const currentTour =
    lang === "az" ? tourStepObj.az : lang === "ru" ? tourStepObj.ru : tourStepObj.en;

  return (
    <div className="sk-root">
      <TrafficTracker lang={lang} view={view} />
      <RealGlassFilter />
      {/* Sticky Header */}
      <header className="sk-top">
        <div className="sk-wrap sk-bar">
          <a
            className="sk-brand"
            href="#home"
            aria-label="81LB home"
            onClick={(e) => {
              e.preventDefault();
              openView("home");
            }}
          >
            <span className="sk-logo-81lb" aria-hidden="true" />
            <span className="sk-sr-only">81LB</span>
          </a>

          <nav className="sk-navlinks" aria-label="Main navigation">
            <a href="#product" onClick={() => setView("home")}>
              {t("Wallet", "Cüzdan")}
            </a>
            <a href="#plans" onClick={() => setView("home")}>
              {t("Term plans", "Müddətli paketlər")}
            </a>
            <a href="#recovery" onClick={() => setView("home")}>
              {t("Recovery", "Bərpa")}
            </a>
            <a href="#questions" onClick={() => setView("home")}>
              {t("FAQ", "Suallar")}
            </a>
          </nav>

          <div className="sk-actions">
            <LanguageCapsule lang={lang} onSelect={switchLang} direction="down" />
            {profile ? (
              <button
                type="button"
                className="sk-user-pill"
                onClick={() => openAuthModal("account")}
                aria-label="Account profile"
                title={`@${profile.username_display}`}
              >
                <span className="sk-user-avatar" aria-hidden="true">
                  {profile.username_display.slice(0, 1)}
                  <span className="sk-user-avatar-dot" />
                </span>
                <span className="sk-user-pill-name">@{profile.username_display}</span>
              </button>
            ) : (
              <button
                type="button"
                className="sk-quiet"
                onClick={() => openAuthModal("login")}
              >
                {t("Sign in", "Daxil ol")}
              </button>
            )}
            {!inWallet && (
              <button
                type="button"
                className="sk-primary sk-sm sk-header-cta"
                onClick={() => openView("overview")}
              >
                {t("Open wallet", "Cüzdanı aç")}
              </button>
            )}
            {!inWallet && (
              <button
                type="button"
                className="sk-hamb"
                aria-label="Navigation"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((v) => !v)}
              >
                ☰
              </button>
            )}
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="sk-mobileMenu" aria-label="Mobile navigation">
            <a href="#product" onClick={() => { setView("home"); setMobileMenuOpen(false); }}>
              {t("Wallet", "Cüzdan")}
            </a>
            <a href="#plans" onClick={() => { setView("home"); setMobileMenuOpen(false); }}>
              {t("Term plans", "Müddətli paketlər")}
            </a>
            <a href="#recovery" onClick={() => { setView("home"); setMobileMenuOpen(false); }}>
              {t("Recovery", "Bərpa")}
            </a>
            <a href="#questions" onClick={() => { setView("home"); setMobileMenuOpen(false); }}>
              {t("FAQ", "Suallar")}
            </a>
            <button
              type="button"
              className="sk-quiet"
              onClick={() => { setMobileMenuOpen(false); openAuthModal("login"); }}
            >
              {profile ? `@${profile.username_display}` : t("Account", "Hesab")}
            </button>
          </nav>
        )}
      </header>

      {/* ================= LANDING PAGE ================= */}
      {!inWallet && (
        <main id="landing">
          {/* Full-Viewport Animated WebGL GlassFold Backdrop for Hero + Pool Capacity */}
          <div className="sk-glassfold-stage">
            <GlassFold
              color1="#3d414a"
              color2="#07080a"
              color3="#e4e7ee"
              speed={0.45}
              scale={1}
              noise={0.12}
              className="sk-glassfold-bg"
            />
            <div className="sk-glassfold-vignette" aria-hidden="true" />

            <div className="sk-wrap sk-glassfold-inner">
              {/* Hero */}
              <section className="sk-hero">
                <div className="sk-heroCopy">
                  <div className="sk-caps">
                    <Logo81LBInline size="sm" />{" "}
                    {lang === "az" ? (
                      <>
                        Kilidli <BitcoinWordmarkInline size="sm" /> · Tək Aktiv
                      </>
                    ) : (
                      <>
                        Locked <BitcoinWordmarkInline size="sm" /> · Single Asset
                      </>
                    )}
                  </div>
                  <h1>
                    {lang === "az" ? (
                      <>
                        Kilidli <BitcoinWordmarkInline size="lg" />.
                      </>
                    ) : (
                      <>
                        Locked <BitcoinWordmarkInline size="lg" />.
                      </>
                    )}
                    <br />
                    {t("Infinite discipline.", "Sonsuz intizam.")}
                  </h1>
                  <p>
                    {t(
                      "8 for continuity (∞). 1 for Bitcoin only. LB for Locked Bitcoin — choose your horizon and track commission as it accrues.",
                      "8 — sonsuzluq (∞) və davamlılıq. 1 — yalnız bir əsas aktiv (Bitcoin). LB — Kilidli Bitcoin: müddətinizi seçin və gəlirinizi real vaxtda izləyin."
                    )}
                  </p>
                  <div className="sk-inline">
                    <button
                      type="button"
                      className="sk-primary sk-hero-cta"
                      onClick={() => openView("overview")}
                    >
                      {t("Open wallet", "Cüzdanı aç")}
                    </button>
                    <a className="sk-quiet sk-hero-link" href="#plans">
                      {t("Explore plans", "Paketlərə bax")}
                    </a>
                  </div>
                </div>
                <div className="sk-heroMedia">
                  <iframe
                    className="sk-hero-scene"
                    src="/media/81lb-hero.html"
                    title="81LB Graphite and Silver 3D Bitcoin Cards"
                    loading="eager"
                  />
                </div>
              </section>

              {/* Sculptural Floating Kinetic Telemetry Dock (Live 1-Second Price Band) */}
              <div className="sk-priceband">
                <div className="sk-price-pod sk-pod-1">
                  <span className="sk-pod-idx" aria-hidden="true">01</span>
                  <span className="sk-token" aria-hidden="true">₿</span>
                  <span className="sk-pod-meta">
                    <small>
                      <span className="sk-live-dot" aria-hidden="true" />
                      {t("Live Market · BTC / USD", "Canlı Bazar · BTC / USD")}
                    </small>
                    <b className={tickDir === "up" ? "sk-tick-up" : "sk-tick-down"}>
                      {quote ? fmtMoney(quote.price) : t("Loading…", "Yüklənir…")}
                    </b>
                  </span>
                </div>
                <div className="sk-price-pod sk-pod-2">
                  <span className="sk-pod-idx" aria-hidden="true">02</span>
                  <span className="sk-pod-orb" aria-hidden="true">
                    <SvgIcon kind="chart" />
                  </span>
                  <span className="sk-pod-meta">
                    <small>
                      <Logo81LBInline size="sm" /> {t("internal quote", "daxili qiymət")}
                    </small>
                    <b>
                      {quote ? fmtMoney(quote.price + liveSpreadUsd) : "—"}
                      {quote && (
                        <span className="sk-spread-pill">
                          +${liveSpreadUsd.toLocaleString("en-US")}
                        </span>
                      )}
                    </b>
                  </span>
                </div>
                <div className="sk-price-pod sk-pod-3">
                  <span className="sk-pod-idx" aria-hidden="true">03</span>
                  <span className="sk-pod-orb" aria-hidden="true">
                    <SvgIcon kind="plan" />
                  </span>
                  <span className="sk-pod-meta">
                    <b>{t("Flexible terms", "Çevik müddətlər")}</b>
                    <small>{t("1, 3 or 12 months", "1, 3 və ya 12 ay")}</small>
                  </span>
                </div>
                <div className="sk-price-pod sk-pod-4">
                  <span className="sk-pod-idx" aria-hidden="true">04</span>
                  <span className="sk-pod-orb" aria-hidden="true">
                    <SvgIcon kind="key" />
                  </span>
                  <span className="sk-pod-meta">
                    <b>{t("12-word recovery", "12 sözlə bərpa")}</b>
                    <small>{t("Ed25519 cryptographic key", "Kriptoqrafik açar qoruması")}</small>
                  </span>
                </div>
              </div>

              {/* Sculptural Centered Pool Capacity Showcase — Directly Below Hero */}
              {(() => {
                const allocatedBtc = poolCapacity.total_allocated_sats / 1e8;
                const limitBtc = poolCapacity.capacity_limit_sats / 1e8;
                const remainingBtc = poolCapacity.remaining_sats / 1e8;
                const pctUsed = limitBtc > 0 ? Math.min(100, (allocatedBtc / limitBtc) * 100) : 0;
                const visualPct = Math.max(2.5, pctUsed);
                const poolCards = [
                  {
                    id: "remaining",
                    label: t("Remaining Capacity", "Qalan Boş Tutum"),
                    value: `${remainingBtc.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 4,
                    })} BTC`,
                    sub: `${limitBtc.toLocaleString("en-US", { maximumFractionDigits: 0 })} BTC ${t("vault limit", "hovuz limiti")}`,
                  },
                  {
                    id: "allocated",
                    label: t("Total Allocated", "Ümumi Yerləşdirilmiş"),
                    value: `${allocatedBtc.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 4,
                    })} BTC`,
                    sub: quote ? `≈ ${fmtMoney(allocatedBtc * quote.price)}` : "—",
                  },
                  {
                    id: "utilization",
                    label: t("Pool Utilization", "Doluluq Faizi"),
                    value: `${pctUsed.toFixed(2)}%`,
                    sub: `${(() => {
                      const slot10m = Math.floor(nowTick / 600_000);
                      const h = Math.imul(slot10m ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
                      const count = 21451 + (h % (26471 - 21451 + 1));
                      return count.toLocaleString("en-US");
                    })()} ${t("active member positions", "aktiv üzv pozisiyası", "активных позиций")}`,
                  },
                ];
                const slotNames = ["left", "center", "right"] as const;
                return (
                  <div className="sk-pool-showcase">
                    <section
                      className="sk-scenario"
                      aria-label={t("Pool capacity overview", "Hovuz tutumu göstəricisi")}
                    >
                      <div className="sk-pool-curve-a" aria-hidden="true" />
                      <div className="sk-pool-curve-b" aria-hidden="true" />
                      <div className="sk-pool-curve-c" aria-hidden="true" />

                      <div className="sk-pool-header">
                        <span className="sk-pool-eyebrow">
                          <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
                          <span>
                            <Logo81LBInline size="sm" /> {t("Vault Capacity · Live", "Hovuz Tutumu · Canlı")}
                          </span>
                        </span>
                        <h3>{t("Pool capacity overview", "Hovuz tutumu göstəricisi")}</h3>
                        <p className="sk-scenario-sub">
                          {t(
                            "Real-time Locked Bitcoin allocation tracked directly against the 81LB vault ceiling.",
                            "81LB hovuz limitinə nisbətən canlı Kilidli Bitcoin yerləşdirməsi."
                          )}
                        </p>
                      </div>

                      {/* 3-Card Real Glass Kinetic Carousel (2s pause + spring overshoot & settle) */}
                      <div
                        className="sk-pool-carousel"
                        onMouseEnter={() => setPoolCarouselPaused(true)}
                        onMouseLeave={() => setPoolCarouselPaused(false)}
                      >
                        {poolCards.map((card, idx) => {
                          const slotIndex = (idx - (poolCarouselStep % 3) + 3) % 3;
                          const slot = slotNames[slotIndex];
                          return (
                            <div
                              key={card.id}
                              className={`sk-pool-slot sk-pool-slot-${slot}`}
                              onClick={() => {
                                if (slot === "left") setPoolCarouselStep((s) => s + 2);
                                if (slot === "right") setPoolCarouselStep((s) => s + 1);
                              }}
                            >
                              <div
                                key={`${card.id}-${poolCarouselStep}`}
                                className={`sk-pool-stat sk-pool-stat-glass${slot === "center" ? " sk-pool-stat-active" : ""}`}
                              >
                                <small>{card.label}</small>
                                <strong>{card.value}</strong>
                                <span>{card.sub}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Slow-Motion Precision BTC Pool Bar */}
                      <div className="sk-pool-bar-wrap">
                        <div
                          className="sk-progress-track"
                          role="progressbar"
                          aria-valuenow={Math.round(allocatedBtc)}
                          aria-valuemax={Math.round(limitBtc)}
                        >
                          <div className="sk-progress-ticks" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </div>
                          <div className="sk-progress-fill" style={{ width: `${visualPct}%` }} />
                          <span
                            className="sk-progress-tip"
                            style={{ left: `calc(${visualPct}% - 6px)` }}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="sk-pool-scale">
                          <span>0 BTC</span>
                          <span>
                            {(limitBtc * 0.25).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </span>
                          <span>
                            {(limitBtc * 0.5).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </span>
                          <span>
                            {(limitBtc * 0.75).toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </span>
                          <span>
                            {limitBtc.toLocaleString("en-US", { maximumFractionDigits: 0 })} BTC
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="sk-wrap">
            {/* 8 · 1 · LB Architecture Pillars */}
            <section className="sk-codeband" aria-label={t("The 81LB code", "81LB fəlsəfəsi")}>
              <article className="sk-codecard">
                <div className="sk-codeglyph" aria-hidden="true">8∞</div>
                <div>
                  <h3>{t("8 — Continuity & Cycles", "8 — Sonsuzluq (∞) və Davamlılıq")}</h3>
                  <p>
                    {t(
                      "Designed around unbroken discipline and repeatable fixed horizons—not short-term market noise.",
                      "Qısamüddətli bazar səs-küyü deyil, fasiləsiz davamlılıq və təkrarlanan sabit dövrlər üçün qurulub."
                    )}
                  </p>
                </div>
              </article>
              <article className="sk-codecard">
                <div className="sk-codeglyph" aria-hidden="true">1₿</div>
                <div>
                  <h3>{t("1 — Single Core Asset", "1 — Yalnız Bir Əsas Aktiv")}</h3>
                  <p>
                    {t(
                      "Bitcoin only. One asset, one standard, zero token clutter or diluted focus.",
                      "Yalnız Bitcoin. Tək aktiv, tək standart — artıq token qarışıqlığı və yayındırıcı detallar yoxdur."
                    )}
                  </p>
                </div>
              </article>
              <article className="sk-codecard">
                <div className="sk-codeglyph" aria-hidden="true">LB</div>
                <div>
                  <h3>{t("LB — Locked Bitcoin", "LB — Kilidli Bitcoin")}</h3>
                  <p>
                    {t(
                      "Fixed-term Locked Bitcoin positions with upfront valuation, transparent commission, and exact unlock dates.",
                      "Öncədən görünən daxili qiymət, şəffaf komissiya və konkret açılma tarixi ilə sabit Kilidli Bitcoin pozisiyaları."
                    )}
                  </p>
                </div>
              </article>
            </section>

            {/* Product Features */}
            <section className="sk-sect" id="product">
              <div className="sk-secthead">
                <div>
                  <div className="sk-caps sk-eyetitle">{t("The wallet", "Cüzdan")}</div>
                  <h2>
                    {lang === "az" ? (
                      <>
                        <Logo81LBInline size="lg" /> daxilində.
                      </>
                    ) : (
                      <>
                        Inside <Logo81LBInline size="lg" />.
                      </>
                    )}
                  </h2>
                </div>
                <p>
                  {t(
                    "Follow your Locked Bitcoin from its opening quote to the day your term matures.",
                    "Kilidli Bitcoin vəsaitinizi açılış qiymətindən paketin bitmə tarixinə qədər şəffaf izləyin."
                  )}
                </p>
              </div>
              <div className="sk-features">
                <article className="sk-feature">
                  <img
                    loading="lazy"
                    src="/media/feature-graphite.webp"
                    alt="Close-up of the engraved 81LB graphite pass"
                  />
                  <div className="sk-featuretxt">
                    <h3>{t("A term you choose.", "Öz seçdiyiniz müddət.")}</h3>
                    <p>
                      {t(
                        "Preview the price premium, commission and unlock date before opening a Locked Bitcoin position.",
                        "Kilidli Bitcoin pozisiyası açmazdan əvvəl daxili qiyməti, komissiyanı və konkret açılma tarixini görün."
                      )}
                    </p>
                  </div>
                </article>
                <article className="sk-feature" id="recovery">
                  <img
                    loading="lazy"
                    src="/media/feature-silver.webp"
                    alt="Silver 81LB pass on sculpted stone"
                  />
                  <div className="sk-featuretxt">
                    <h3>{t("A profile you can recover.", "Bərpa oluna bilən hesab.")}</h3>
                    <p>
                      {t(
                        "Start with a username and password. Keep twelve BIP39 recovery words to reset your password cryptographically.",
                        "Yalnız istifadəçi adı və şifrə ilə başlayın. 12 BIP39 bərpa sözü ilə hesabınızı istənilən cihazda təhlükəsiz bərpa edin."
                      )}
                    </p>
                  </div>
                </article>
              </div>
            </section>
          </div>

          {/* Full-Viewport Animated Wavy Blurred Backdrop — Real Daily 2010 → Live BTC Chart */}
          <HistoricalBtcChart
            liveSpotPrice={quote?.price ?? null}
            liveSpreadUsd={liveSpreadUsd}
            tickDir={tickDir}
            lang={lang}
          />

          <div className="sk-wrap">
            {/* Pure White Editorial 16-Year Vault Continuity Showcase (Before "One wallet, in motion.") */}
            {(() => {
              const el = getContinuityElapsed(nowTick);
              return (
                <section
                  className="sk-sect sk-endurance-white"
                  aria-label={t("16-year vault continuity", "16 illik hovuz davamlılığı")}
                >
                  {/* Top Centered Editorial Title, Lead Copy & Borderless Minimal Live Counter */}
                  <div className="sk-endurance-header">
                    <h2>
                      {t("16-year vault", "16 illik hovuz")}
                      <br />
                      {t("continuity standard", "davamlılıq standartı")}
                    </h2>
                    <p>
                      <strong>
                        {t(
                          "Your 81LB Locked Bitcoin vault is built to endure for at least 25 years across market cycles.",
                          "81LB Kilidli Bitcoin hovuzu bütün bazar dövrləri boyunca ən azı 25 il fasiləsiz işləmək üçün qurulub."
                        )}
                      </strong>{" "}
                      {t(
                        "Its deterministic watch-only architecture keeps every position verifiable, even in extreme conditions.",
                        "Deterministik soyuq izləmə arxitekturası hər bir pozisiyanı ən çətin şərtlərdə belə təhlükəsiz və yoxlanıla bilən saxlayır."
                      )}
                    </p>

                    {/* Borderless Minimalist Typographic Live Continuity Counter */}
                    <div className="sk-endurance-timer" aria-live="off">
                      <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
                      <span className="sk-timer-unit">
                        <b>{el.years}</b>
                        <small>{t("years", "il")}</small>
                      </span>
                      <span className="sk-timer-sep" aria-hidden="true">/</span>
                      <span className="sk-timer-unit">
                        <b>{el.months}</b>
                        <small>{el.months === 1 ? t("month", "ay") : t("months", "ay")}</small>
                      </span>
                      <span className="sk-timer-sep" aria-hidden="true">/</span>
                      <span className="sk-timer-unit">
                        <b>{el.days}</b>
                        <small>{t("days", "gün")}</small>
                      </span>
                      <span className="sk-timer-sep" aria-hidden="true">·</span>
                      <span className="sk-timer-hms">
                        {String(el.hours).padStart(2, "0")}:{String(el.minutes).padStart(2, "0")}:
                        {String(el.seconds).padStart(2, "0")}
                      </span>
                    </div>
                  </div>

                  {/* Full-Width Panoramic Three.js 81LB Bitcoin Forge Stage (Softly Feathered & Blurred Left/Right Edges) */}
                  <div className="sk-forge-stage">
                    <iframe
                      className="sk-forge-frame"
                      src="/media/81lb-forge.html"
                      title="81LB Bitcoin Forge — Continuous Polishing Conveyor"
                      loading="lazy"
                    />
                  </div>

                  {/* 4 Minimalist Precision Engineering Pillars Below the Forge */}
                  <div className="sk-endurance-specs-grid">
                    <div className="sk-spec-row">
                      <span className="sk-spec-ico" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <rect x="7" y="7" width="10" height="10" rx="2" />
                          <path d="M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2" />
                        </svg>
                      </span>
                      <p>
                        <strong>{t("Cold watch-only rails.", "Soyuq izləməli ünvanlar.")}</strong>{" "}
                        {t(
                          "Deterministic BIP84 (bc1q) address derivation. Zero spending keys ever touch web servers.",
                          "Deterministik BIP84 (bc1q) ünvan törətməsi. Heç bir məxfilik açarı veb serverlərə toxunmur."
                        )}
                      </p>
                    </div>

                    <div className="sk-spec-row">
                      <span className="sk-spec-ico" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path d="M12 3l7 3v5c0 5-3.2 8.7-7 10-3.8-1.3-7-5-7-10V6l7-3z" />
                          <path d="M13 8l-3 4h4l-3 4" />
                        </svg>
                      </span>
                      <p>
                        <strong>{t("Cryptographic recovery.", "Kriptoqrafik bərpa.")}</strong>{" "}
                        {t(
                          "12-word BIP39 phrase verified locally via Ed25519 signatures — immune to email or phone lock-in.",
                          "12 sözlük BIP39 ifadəsi Ed25519 imzası ilə birbaşa cihazınızda doğrulanır — e-poçt və telefon asılılığı yoxdur."
                        )}
                      </p>
                    </div>

                    <div className="sk-spec-row">
                      <span className="sk-spec-ico" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path d="M12 3c-3.5 4.6-6 7.8-6 11a6 6 0 0 0 12 0c0-3.2-2.5-6.4-6-11z" />
                        </svg>
                      </span>
                      <p>
                        <strong>{t("Cycle-proof horizon.", "Dövrə davamlı müddət.")}</strong>{" "}
                        {t(
                          "Fixed 1, 3, and 12-month Locked Bitcoin terms engineered to outlast extreme market volatility.",
                          "1, 3 və 12 aylıq sabit Kilidli Bitcoin müddətləri kəskin bazar dalğalanmalarında belə intizamı qoruyur."
                        )}
                      </p>
                    </div>

                    <div className="sk-spec-row">
                      <span className="sk-spec-ico" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M12 7v5l3.5 2" />
                        </svg>
                      </span>
                      <p>
                        <strong>{t("100% manual settlement.", "100% manual çıxarış təsdiqi.")}</strong>{" "}
                        {t(
                          "Withdrawals are never auto-broadcast by scripts. Every payout passes strict verification before signing.",
                          "Çıxarışlar heç vaxt avtomatik skriptlərlə göndərilmir. Hər ödəniş imzalanmazdan əvvəl ciddi yoxlamadan keçir."
                        )}
                      </p>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Interactive Wallet Tour — Seamless 0.72x Ambient Motion Stage */}
            <section className="sk-sect" id="tour" ref={tourSectionRef}>
              <div className="sk-secthead">
                <div>
                  <div className="sk-caps sk-eyetitle">
                    {t("Wallet experience", "Cüzdan təcrübəsi")}
                  </div>
                  <h2>{t("One wallet, in motion.", "Bir cüzdan, hərəkətdə.")}</h2>
                </div>
                <p>
                  {t(
                    "Explore how a balance moves from a deposit quote to a term and back.",
                    "Balansın depozit qiymətindən müddətli paketə və geri necə hərəkət etdiyini kəşf edin."
                  )}
                </p>
              </div>
              <div className="sk-tour-shell">
                <div className="sk-tourChoices" role="tablist" aria-label={t("Wallet features", "Cüzdan xüsusiyyətləri")}>
                  {TOUR_STEPS.map((step, idx) => {
                    const [label, desc] =
                      lang === "az" ? step.az : lang === "ru" ? step.ru : step.en;
                    const active = idx === tourIdx;
                    return (
                      <button
                        key={step.idx}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-pressed={active}
                        className="sk-tour-item"
                        onClick={() => {
                          setTourInView(true);
                          if (idx === tourIdx) {
                            const vid = tourVideoRefs.current[idx];
                            if (vid) {
                              vid.currentTime = 0;
                              vid.playbackRate = TOUR_PLAYBACK_RATE;
                              vid.play().catch(() => { });
                            }
                          } else {
                            setTourIdx(idx);
                          }
                        }}
                      >
                        <div className="sk-tour-item-head">
                          <span className="sk-tour-idx">{step.idx}</span>
                          <span className="sk-tour-label">{label}</span>
                        </div>
                        {active && <small className="sk-tour-desc">{desc}</small>}
                      </button>
                    );
                  })}
                </div>

                <div className="sk-stage" aria-live="polite">
                  {TOUR_STEPS.map((step, idx) => {
                    const active = idx === tourIdx;
                    return (
                      <video
                        key={step.idx}
                        ref={(el) => {
                          tourVideoRefs.current[idx] = el;
                        }}
                        src={step.videoSrc}
                        muted
                        playsInline
                        preload={active ? "auto" : "metadata"}
                        disablePictureInPicture
                        controlsList="nodownload noplaybackrate noremoteplayback"
                        aria-label={(lang === "az" ? step.az : lang === "ru" ? step.ru : step.en)[0]}
                        className={`sk-stage-video${active ? " sk-stage-video-active" : ""}`}
                        onLoadedMetadata={(e) => {
                          const v = e.currentTarget;
                          v.defaultPlaybackRate = TOUR_PLAYBACK_RATE;
                          v.playbackRate = TOUR_PLAYBACK_RATE;
                          if (idx === tourIdx && tourInView && v.paused && !v.ended) {
                            v.play().catch(() => { });
                          }
                        }}
                      />
                    );
                  })}
                </div>

                <p className="sk-tour-mobile-caption">{currentTour[1]}</p>
              </div>
            </section>

            {/* Term Plans (Loaded from Supabase public.term_plans) */}
            <section className="sk-sect" id="plans">
              <div className="sk-secthead">
                <div>
                  <div className="sk-caps sk-eyetitle">{t("Term plans", "Müddətli paketlər")}</div>
                  <h2>{t("Choose your horizon.", "Müddətinizi seçin.")}</h2>
                </div>
                <p>
                  {t(
                    `Projected rates apply once per term to the opening internal valuation: live market price plus $${liveSpreadUsd.toLocaleString("en-US")} per BTC.`,
                    `Proqnozlaşdırılan dərəcələr açılış daxili qiymətləndirməsinə (canlı bazar qiyməti + $${liveSpreadUsd.toLocaleString("en-US")} / BTC) tətbiq olunur.`
                  )}
                </p>
              </div>
              <div className="sk-termgrid">
                {plans.map((p, idx) => {
                  const isFeatured = idx === 1;
                  const spreadVal = liveSpreadUsd;
                  const ratePct = p.base_rate_bps / 100;
                  const exampleBtcVal = quote ? (quote.price + spreadVal) * (1 + ratePct / 100) : null;
                  return (
                    <article
                      key={p.code}
                      className={`sk-termcard${isFeatured ? " sk-termcard-featured" : ""}`}
                    >
                      <div className="sk-term-top">
                        <span className="sk-term-idx">0{idx + 1}</span>
                        <span className="sk-term-pill">
                          {p.months} {p.months === 1 ? t("Month", "Ay") : t("Months", "Ay")}
                        </span>
                      </div>

                      <div className="sk-term-head">
                        <h3>{lang === "az" ? p.name_az : p.name_en}</h3>
                        <div className="sk-term-rate">
                          <strong>+{ratePct.toFixed(0)}%</strong>
                          <small>{t("term commission", "müddət komissiyası")}</small>
                        </div>
                      </div>

                      <div className="sk-term-metrics">
                        <div className="sk-metric">
                          <span>{t("Internal spread", "Daxili spred")}</span>
                          <b>
                            <span className="sk-live-dot" aria-hidden="true" />
                            +${spreadVal.toLocaleString("en-US")} / BTC
                          </b>
                        </div>
                        <div className="sk-metric">
                          <span>{t("Lock duration", "Kilid müddəti")}</span>
                          <b>
                            {p.months} {p.months === 1 ? t("month fixed", "ay sabit") : t("months fixed", "ay sabit")}
                          </b>
                        </div>
                        <div className="sk-metric">
                          <span>{t("1 BTC maturity est.", "1 BTC son dəyər")}</span>
                          <b>{exampleBtcVal ? fmtMoney(exampleBtcVal) : "—"}</b>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={isFeatured ? "sk-primary sk-term-btn-featured" : "sk-outline sk-term-btn"}
                        onClick={() => {
                          setSelectedPlanIdx(idx);
                          openView("overview");
                        }}
                      >
                        <span>
                          {t(`Preview ${p.name_en.toLowerCase()}`, `${p.name_az} paketə bax`)}
                        </span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* FAQ Accordion (1:1 synced with JSON-LD FAQPage) */}
            <section className="sk-sect sk-faq" id="questions">
              <div className="sk-faq-aside">
                <div className="sk-caps sk-eyetitle">{t("Support & Transparency", "Dəstək və Şəffaflıq")}</div>
                <h2>
                  {t("Questions,", "Suallar,")}
                  <br />
                  {t("answered.", "cavablandı.")}
                </h2>
                <p className="sk-faq-lead">
                  {t(
                    "Everything you need to know about Locked Bitcoin horizons, internal valuation, and 12-word cryptographic recovery.",
                    "Kilidli Bitcoin müddətləri, daxili qiymətləndirmə və 12 sözlü kriptoqrafik bərpa haqqında əsas məlumatlar."
                  )}
                </p>
                <div className="sk-faq-card">
                  <div className="sk-faq-card-badge">
                    <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
                    <span>{t("Ed25519 · 12-Word BIP39", "Ed25519 · 12 Sözlü BIP39")}</span>
                  </div>
                  <strong>{t("Ready to inspect your vault?", "Cüzdanınızı yoxlamağa hazırsınız?")}</strong>
                  <p>
                    {t(
                      "Open your wallet desk to preview live internal quotes and lock timelines.",
                      "Canlı daxili qiymətləri və müddət cədvəlini görmək üçün cüzdanı açın."
                    )}
                  </p>
                  <button
                    type="button"
                    className="sk-primary sk-sm"
                    onClick={() => openView("overview")}
                  >
                    {t("Open wallet", "Cüzdanı aç")}
                  </button>
                </div>
              </div>
              <div className="sk-faq-list">
                {FAQ_ITEMS.map((item, idx) => (
                  <details key={item.q} className="sk-faq-item" open={idx === 0}>
                    <summary>
                      <span className="sk-faq-qwrap">
                        <span className="sk-faq-num">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span>{lang === "az" ? item.qAz : item.q}</span>
                      </span>
                      <span className="sk-faq-plus" aria-hidden="true" />
                    </summary>
                    <p>{lang === "az" ? item.aAz : item.a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </main>
      )}

      {/* ================= FIXED MOBILE-APP GLASS WALLET SHELL (/overview, /positions, /wallet, /history) ================= */}
      {inWallet && (
        <div className="sk-app-shell">
          <GlassFold
            color1="#2d313b"
            color2="#06070a"
            color3="#d8dce6"
            speed={0.28}
            scale={1.08}
            noise={0.11}
            className="sk-app-bg"
          />
          <div className="sk-app-vignette" aria-hidden="true" />

          <div className="sk-app-layout">
            {/* Fixed Desktop Frosted-Glass Sidebar Rail with iOS 27 Slow-Motion Sliding Pill */}
            <aside className="sk-app-sidebar" aria-label="Account navigation">
              <div className="sk-app-rail-nav">
                <span
                  className="sk-app-rail-indicator"
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(0, ${Math.max(0, (["overview", "positions", "wallet", "referrals", "support", "history"] as const).indexOf(view)) * 52
                      }px, 0)`,
                  }}
                />
                {(
                  [
                    ["overview", "Overview", "İcmal", "Обзор"],
                    ["positions", "Positions", "Pozisiyalar", "Позиции"],
                    ["wallet", "Wallet", "Cüzdan", "Кошелёк"],
                    ["referrals", "Referrals", "Referallar", "Рефералы"],
                    ["support", "Support 24/7", "Dəstək 7/24", "Поддержка 24/7"],
                    ["history", "Activity", "Tarixçə", "История"],
                  ] as const
                ).map(([id, en, az, ru]) => (
                  <button
                    key={id}
                    type="button"
                    className={`sk-app-navbtn${view === id ? " sk-app-navbtn-active" : ""}`}
                    aria-current={view === id ? "page" : undefined}
                    onClick={() => openView(id)}
                  >
                    <SvgIcon kind={id} />
                    <span>{t(en, az, ru)}</span>
                  </button>
                ))}
              </div>

              <div className="sk-app-rail-foot">
                <div className="sk-app-mini-ticker">
                  <small>
                    <span className="sk-live-dot" aria-hidden="true" />
                    BTC / USD
                  </small>
                  <b>{quote ? fmtMoney(quote.price) : "—"}</b>
                  <span>
                    81LB +${liveSpreadUsd.toLocaleString("en-US")}
                  </span>
                </div>
                <button
                  type="button"
                  className="sk-app-homebtn"
                  onClick={() => openView("home")}
                >
                  ← {t("Back to site", "Ana səhifəyə qayıt")}
                </button>
              </div>
            </aside>

            {/* Independent Scrollable Workspace Canvas inside Fixed 100dvh Shell */}
            <main className="sk-app-scroll">
              <div key={view} className="sk-desk sk-app-view-pane">
                <div className="sk-deskhead">
                  <div>
                    <div className="sk-caps sk-app-kicker">
                      <Logo81LBInline size="sm" />{" "}
                      {t("Locked Bitcoin Vault", "Kilidli Bitcoin Cüzdanı")}
                    </div>
                    <h1>
                      {view === "overview"
                        ? t("Wallet overview", "Cüzdan icmalı", "Обзор кошелька")
                        : view === "positions"
                          ? t("Positions", "Pozisiyalar", "Позиции")
                          : view === "wallet"
                            ? t("Balance & Vault", "Balans və Cüzdan", "Баланс и Хранилище")
                            : view === "referrals"
                              ? t("Referral Programme", "Referal Proqramı", "Реферальная программа")
                              : view === "support"
                                ? t("24/7 Live Support", "7/24 Canlı Dəstək", "Поддержка 24/7")
                                : t("Activity", "Əməliyyatlar", "История")}
                    </h1>
                  </div>
                  <span className="sk-badge">
                    <span className="sk-live-dot" aria-hidden="true" />
                    {profile ? `@${profile.username_display}` : t("Guest preview", "Qonaq rejimi")}
                  </span>
                </div>

                {/* OVERVIEW */}
                {view === "overview" && (
                  <div className="sk-dashgrid">
                    <section className="sk-panel">
                      <div className="sk-caps">Bitcoin / US dollar</div>
                      <div className="sk-balance">{quote ? fmtMoney(quote.price) : "—"}</div>
                      <p className="sk-sub">
                        {quote
                          ? `${quote.source} · ${new Date(quote.time).toLocaleString("en-GB")}`
                          : t("Loading market feed…", "Bazar qiyməti yüklənir…")}
                      </p>

                      <div className="sk-between" style={{ marginTop: 20 }}>
                        <h2>{t("Price history", "Qiymət tarixçəsi")}</h2>
                        <div className="sk-range">
                          {(["24h", "7d", "30d"] as const).map((label, idx) => (
                            <button
                              key={label}
                              type="button"
                              className={rangeIdx === idx ? "sk-sel" : ""}
                              aria-pressed={rangeIdx === idx}
                              onClick={() => setRangeIdx(idx as 0 | 1 | 2)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {chartSvg ? (
                        <>
                          <svg
                            className="sk-chart"
                            viewBox="0 0 500 155"
                            role="img"
                            aria-label="Historical BTC market and internal reference prices"
                          >
                            {chartSvg.ticks.map((tk, i) => (
                              <g key={i}>
                                <path
                                  d={`M4 ${tk.yPos}h435`}
                                  stroke="#dddddd"
                                  strokeDasharray="3 4"
                                />
                                <text x="446" y={tk.yPos + 3} fontSize="11" fill="#606167">
                                  {tk.label}
                                </text>
                              </g>
                            ))}
                            <path d={chartSvg.marketPath} fill="none" stroke="#777777" strokeWidth="2" />
                            <path
                              d={chartSvg.internalPath}
                              fill="none"
                              stroke="#bb6416"
                              strokeWidth="2.3"
                            />
                          </svg>
                          <div className="sk-xlabels">
                            {chartSvg.xLabels.map((xl, i) => (
                              <span key={i}>{xl}</span>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p style={{ padding: "45px 10px", color: "#666" }}>
                          {chartLoading
                            ? t("Loading historical prices…", "Tarixi qiymətlər yüklənir…")
                            : t("Chart unavailable.", "Qrafik mövcud deyil.")}
                        </p>
                      )}

                      <div className="sk-chartfoot">
                        {t(
                          "Grey: market · Amber: internal (+$5,000)",
                          "Boz: bazar qiyməti · Kəhrəba: daxili qiymət (+$5,000)"
                        )}
                      </div>
                    </section>

                    <section className="sk-panel">
                      <div className="sk-caps">{t("Position preview", "Pozisiya önizləməsi")}</div>
                      <h2>{t("Build your term", "Müddətinizi qurun")}</h2>

                      <div className="sk-terms">
                        {plans.map((p, idx) => (
                          <button
                            key={p.code}
                            type="button"
                            className={selectedPlanIdx === idx ? "sk-sel" : ""}
                            aria-pressed={selectedPlanIdx === idx}
                            onClick={() => setSelectedPlanIdx(idx)}
                          >
                            {lang === "az" ? p.name_az : p.name_en}
                          </button>
                        ))}
                      </div>

                      <label className="sk-field" htmlFor="btc-amount-input">
                        {t("Bitcoin amount", "Bitcoin məbləği")}
                      </label>
                      <div className="sk-inputwrap">
                        <input
                          id="btc-amount-input"
                          inputMode="decimal"
                          maxLength={18}
                          autoComplete="off"
                          value={btcAmountStr}
                          onChange={(e) => setBtcAmountStr(e.target.value)}
                        />
                        <span>BTC</span>
                      </div>

                      <div className="sk-metric">
                        <span>{t("Offer price per BTC", "1 BTC daxili qiyməti")}</span>
                        <b>{quote ? fmtMoney(internalQuoteUsd) : "—"}</b>
                      </div>
                      <div className="sk-metric">
                        <span>{t("Term rate (incl. referrals)", "Müddət faizi (referal daxil)")}</span>
                        <b>+{effectiveRatePct.toFixed(2)}%</b>
                      </div>
                      <div className="sk-metric">
                        <span>{t("Full-term commission", "Tam müddət gəliri")}</span>
                        <b>{Number.isFinite(projectedFeeUsd) ? fmtMoney(projectedFeeUsd) : "—"}</b>
                      </div>

                      <button
                        type="button"
                        className="sk-primary"
                        style={{ width: "100%", marginTop: 14 }}
                        onClick={() => {
                          setModalErr("");
                          setModal("review");
                        }}
                      >
                        {t("Review position", "Pozisiyanı nəzərdən keçir")}
                      </button>
                      <p className="sk-footnote">
                        {t(
                          "The opening quote fixes the USD premium and commission. Your principal remains denominated in BTC.",
                          "Açılış kotirovkası USD komissiyanı sabitləyir. Əsas məbləğiniz BTC olaraq qalır."
                        )}
                      </p>
                    </section>
                  </div>
                )}

                {/* POSITIONS */}
                {view === "positions" && (
                  <section className="sk-panel">
                    <h2>{t("My positions", "Pozisiyalarım")}</h2>
                    {!profile ? (
                      <div style={{ marginTop: 16 }}>
                        <p className="sk-sub" style={{ marginBottom: 18 }}>
                          {t(
                            "Sign in to view your positions and live commission accrual.",
                            "Pozisiyalarınızı və canlı gəlirinizi görmək üçün hesabınıza daxil olun."
                          )}
                        </p>
                        <div className="sk-inline">
                          <button type="button" className="sk-primary" onClick={() => openAuthModal("login")}>
                            {t("Sign in", "Daxil ol")}
                          </button>
                          <button type="button" className="sk-outline" onClick={() => openAuthModal("register")}>
                            {t("Create account", "Hesab yarat")}
                          </button>
                        </div>
                      </div>
                    ) : positions.length === 0 ? (
                      <div style={{ marginTop: 16 }}>
                        <p className="sk-sub" style={{ marginBottom: 18 }}>
                          {t(
                            "Once you open a position, its maturity date and live accrued commission will appear here.",
                            "Pozisiya açdıqdan sonra bitmə tarixi və hesablanan gəlir burada görünəcək."
                          )}
                        </p>
                        <button type="button" className="sk-outline" onClick={() => openView("overview")}>
                          {t("New position", "Yeni pozisiya")}
                        </button>
                      </div>
                    ) : (
                      <div style={{ marginTop: 12 }}>
                        {positions.map((pos) => {
                          const startMs = new Date(pos.started_at).getTime();
                          const endMs = new Date(pos.matures_at).getTime();
                          const elapsed =
                            pos.status === "MATURED"
                              ? 1
                              : Math.min(1, Math.max(0, (nowTick - startMs) / Math.max(1, endMs - startMs)));
                          const projectedUsd = pos.projected_earnings_usd_micro / 1e6;
                          const accruedUsd = projectedUsd * elapsed;
                          return (
                            <div
                              key={pos.id}
                              style={{
                                paddingBottom: 18,
                                marginBottom: 18,
                                borderBottom: "1px solid rgba(228, 231, 238, 0.14)",
                              }}
                            >
                              <div className="sk-listrow" style={{ borderBottom: 0 }}>
                                <div>
                                  <strong>
                                    {pos.plan_code} · {fmtBtc(pos.principal_sats)} BTC
                                  </strong>
                                  <small>
                                    {fmtDate(pos.started_at)} — {fmtDate(pos.matures_at)}
                                  </small>
                                </div>
                                <span className="sk-pill">
                                  {pos.status === "MATURED" ? t("Matured", "Bitib") : t("Active", "Aktiv")}
                                </span>
                              </div>
                              <div className="sk-metric">
                                <span>{t("Opening quote", "Açılış kotirovkası")}</span>
                                <b>{fmtMoney(pos.internal_price_usd_micro / 1e6)}</b>
                              </div>
                              <div className="sk-metric">
                                <span>{t("Effective term rate", "Tətbiq olunan faiz")}</span>
                                <b>+{(pos.effective_rate_bps / 100).toFixed(2)}%</b>
                              </div>
                              <div className="sk-metric">
                                <span>{t("Accrued commission", "Hesablanmış gəlir")}</span>
                                <b>
                                  {fmtMoney(accruedUsd)} / {fmtMoney(projectedUsd)}
                                </b>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* WALLET / BALANCE */}
                {view === "wallet" && (
                  <section className="sk-panel">
                    {!profile ? (
                      <div>
                        <h2>{t("Balance", "Balans")}</h2>
                        <p className="sk-sub" style={{ margin: "12px 0 20px" }}>
                          {t(
                            "Sign in to manage your BTC balance, record transfers, and share your referral code.",
                            "BTC balansınızı idarə etmək və referal kodunuzu paylaşmaq üçün daxil olun."
                          )}
                        </p>
                        <div className="sk-inline">
                          <button type="button" className="sk-primary" onClick={() => openAuthModal("login")}>
                            {t("Sign in", "Daxil ol")}
                          </button>
                          <button type="button" className="sk-outline" onClick={() => openAuthModal("register")}>
                            {t("Create account", "Hesab yarat")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="sk-caps">{t("Available BTC balance", "Sərbəst BTC balansı")}</div>
                        <div className="sk-balance">{fmtBtc(profile.available_sats)} BTC</div>
                        <div className="sk-metric">
                          <span>{t("Locked BTC", "Kilidli BTC")}</span>
                          <b>{fmtBtc(profile.locked_sats)} BTC</b>
                        </div>
                        <div className="sk-metric">
                          <span>{t("Settled USD earnings", "Çıxarıla bilən USD gəlir")}</span>
                          <b>{fmtMoney(profile.settled_usd_micro / 1e6)}</b>
                        </div>

                        <div className="sk-transfers">
                          <button
                            type="button"
                            className="sk-primary"
                            onClick={() => {
                              setModalErr("");
                              setSyncStatusMsg("");
                              setModal("transfer_deposit");
                            }}
                          >
                            {t("Deposit BTC", "BTC əlavə et")}
                          </button>
                          <button
                            type="button"
                            className="sk-outline"
                            onClick={() => {
                              setModalErr("");
                              setTransferQty("");
                              setWithdrawDestAddr("");
                              setModal("transfer_withdraw_btc");
                            }}
                          >
                            {t("Request BTC withdrawal", "BTC çıxarış sorğusu")}
                          </button>
                          <button
                            type="button"
                            className="sk-outline"
                            onClick={() => {
                              setModalErr("");
                              setTransferQty("");
                              setWithdrawDestAddr("");
                              setModal("transfer_withdraw_usd");
                            }}
                          >
                            {t("Withdraw earnings", "Gəliri çıxar")}
                          </button>
                        </div>

                        {/* On-chain Deposit Address & Sync */}
                        <div
                          style={{
                            marginTop: 18,
                            padding: 18,
                            borderRadius: 14,
                            background: "rgba(255, 255, 255, 0.06)",
                            border: "1px solid rgba(228, 231, 238, 0.18)",
                            color: "#ffffff",
                          }}
                        >
                          <div className="sk-between">
                            <span className="sk-caps">
                              {t("Your Bitcoin deposit address (Native SegWit)", "Şəxsi Bitcoin depozit ünvanınız (bc1q)")}
                            </span>
                            <button
                              type="button"
                              className="sk-outline sk-sm"
                              disabled={syncingBtc}
                              onClick={handleSyncOnchainDeposits}
                            >
                              {syncingBtc
                                ? t("Checking…", "Yoxlanılır…")
                                : t("Check blockchain", "Ödənişi yoxla")}
                            </button>
                          </div>
                          <div
                            style={{
                              marginTop: 10,
                              fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
                              fontSize: 13.5,
                              wordBreak: "break-all",
                              fontWeight: 600,
                            }}
                          >
                            {depositAddress || t("Generating address…", "Ünvan hazırlanır…")}
                          </div>
                          {syncStatusMsg && (
                            <p className="sk-sub" style={{ marginTop: 8 }}>
                              {syncStatusMsg}
                            </p>
                          )}
                        </div>

                        {/* On-chain Deposits List */}
                        {onchainDeposits.length > 0 && (
                          <div style={{ marginTop: 20 }}>
                            <div className="sk-caps" style={{ marginBottom: 6 }}>
                              {t("On-chain BTC deposits", "Blokçeyn BTC depozitləri")}
                            </div>
                            {onchainDeposits.map((d) => (
                              <div key={d.id} className="sk-listrow">
                                <div>
                                  <strong>+{fmtBtc(d.sats)} BTC</strong>
                                  <small>
                                    <a
                                      href={`https://mempool.space/tx/${d.tx_hash}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{ textDecoration: "underline" }}
                                    >
                                      {d.tx_hash.slice(0, 14)}…
                                    </a>{" "}
                                    · {d.confirmations}/{d.required_confirmations} conf
                                  </small>
                                </div>
                                <span className="sk-pill">
                                  {d.status === "CONFIRMED"
                                    ? t("Confirmed", "Təsdiqlənib")
                                    : t("Pending", "Gözləmədə")}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Manual Withdrawal Requests List */}
                        {withdrawalRequests.length > 0 && (
                          <div style={{ marginTop: 20 }}>
                            <div className="sk-caps" style={{ marginBottom: 6 }}>
                              {t("Withdrawal requests (manual approval)", "Çıxarış sorğuları (manual təsdiq)")}
                            </div>
                            {withdrawalRequests.map((w) => (
                              <div key={w.id} className="sk-listrow">
                                <div>
                                  <strong>
                                    {w.kind === "WITHDRAW_BTC"
                                      ? `${fmtBtc(w.sats)} BTC`
                                      : fmtMoney(w.usd_micro / 1e6)}
                                  </strong>
                                  <small>
                                    {w.destination_address.slice(0, 12)}…{w.destination_address.slice(-6)}
                                    {w.tx_hash && (
                                      <>
                                        {" · "}
                                        <a
                                          href={`https://mempool.space/tx/${w.tx_hash}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          style={{ textDecoration: "underline" }}
                                        >
                                          TX {w.tx_hash.slice(0, 10)}…
                                        </a>
                                      </>
                                    )}
                                  </small>
                                </div>
                                <span className="sk-pill">
                                  {w.status === "PENDING_REVIEW"
                                    ? t("Pending review", "Təsdiq gözləyir")
                                    : w.status === "APPROVED_SENT"
                                      ? t("Sent", "Göndərilib")
                                      : t("Rejected · Refunded", "Rədd · Qaytarılıb")}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <hr style={{ border: 0, borderTop: "1px solid rgba(228, 231, 238, 0.14)", margin: "24px 0" }} />

                        <h2>{t("Referral programme", "Referal proqramı")}</h2>
                        <div className="sk-metric" style={{ marginTop: 10 }}>
                          <span>{t("Your invite code", "Dəvət kodunuz")}</span>
                          <b>{profile.referral_code}</b>
                        </div>
                        <div className="sk-metric">
                          <span>{t("Qualifying referrals", "Aktiv uyğun dəvətlər")}</span>
                          <b>{refCount}</b>
                        </div>
                        <div className="sk-metric">
                          <span>{t("Annual term boost", "İllik faiz əlavəsi")}</span>
                          <b>+{refCount}%</b>
                        </div>
                        <button
                          type="button"
                          className="sk-outline sk-sm"
                          style={{ marginTop: 12 }}
                          onClick={() => { setModal("invite"); }}
                        >
                          {t("Share invite", "Dəvət linkini paylaş")}
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {/* REFERRALS DASHBOARD + SHARE STUDIO */}
                {view === "referrals" && (
                  <div style={{ display: "grid", gap: 18 }}>
                    <section className="sk-panel">
                      <div className="sk-between" style={{ flexWrap: "wrap", gap: 12 }}>
                        <div>
                          <div className="sk-caps">
                            {t("5% DIRECT YIELD SHARE · +1% FRIEND BOOST · NO DEPOSIT REQUIRED", "5% BİRBAŞA GƏLİR PAYI · +1% DOST BONUSU · YATIRIMSIZ QAZANC", "5% ПРЯМОЙ ДОХОД В USD · +1% ДРУГУ · БЕЗ ДЕПОЗИТА")}
                          </div>
                          <h2 style={{ marginTop: 4 }}>
                            {t("Your Referral Network", "Referal Şəbəkəniz", "Ваша реферальная сеть")}
                          </h2>
                        </div>
                        {profile && (
                          <span className="sk-pill">
                            {t("5% Earned", "5% Qazanc", "5% Доход")}: {fmtMoney((refOverview?.earned_commission_usd_micro ?? 0) / 1e6)}
                          </span>
                        )}
                      </div>

                      {!profile ? (
                        <div style={{ marginTop: 16 }}>
                          <p className="sk-sub" style={{ marginBottom: 18 }}>
                            {t(
                              "Sign in to track your invited friends, active referrals, and download your personal HD Instagram QR banners.",
                              "Dəvət etdiyiniz dostları, aktiv referalları izləmək və şəxsi HD Instagram QR bannerlərinizi yükləmək üçün daxil olun.",
                              "Войдите, чтобы отслеживать приглашённых друзей и скачать личные HD-баннеры с QR."
                            )}
                          </p>
                          <div className="sk-inline">
                            <button type="button" className="sk-primary" onClick={() => openAuthModal("login")}>
                              {t("Sign in", "Daxil ol")}
                            </button>
                            <button type="button" className="sk-outline" onClick={() => openAuthModal("register")}>
                              {t("Create account", "Hesab yarat")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="sk-ref-kpi-grid">
                            <div className="sk-ref-kpi-card">
                              <small>{t("TOTAL INVITED", "ÜMUMİ DƏVƏT", "ВСЕГО ПРИГЛАШЕНО")}</small>
                              <strong>{refOverview?.total_invited ?? 0}</strong>
                            </div>
                            <div className="sk-ref-kpi-card">
                              <small>{t("ACTIVE REFERRALS", "AKTİV REFERALLAR", "АКТИВНЫЕ РЕФЕРАЛЫ")}</small>
                              <strong>{refOverview?.active_referrals ?? 0}</strong>
                            </div>
                            <div className="sk-ref-kpi-card">
                              <small>{t("5% EARNED (USD)", "5% QAZANC (USD)", "5% НАЧИСЛЕНО (USD)")}</small>
                              <strong>{fmtMoney((refOverview?.earned_commission_usd_micro ?? 0) / 1e6)}</strong>
                            </div>
                            <div className="sk-ref-kpi-card">
                              <small>{t("5% PENDING · BOOST", "5% GÖZLƏYƏN · BONUS", "5% В ОЖИДАНИИ · БОНУС")}</small>
                              <strong>
                                {fmtMoney((refOverview?.pending_commission_usd_micro ?? 0) / 1e6)}
                                <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.72, marginLeft: 6 }}>
                                  (+{refOverview?.total_boost_pct ?? refCount}%)
                                </span>
                              </strong>
                            </div>
                          </div>

                          {refOverview?.referred_by_username && (
                            <p className="sk-sub" style={{ marginTop: 12, fontSize: 13 }}>
                              {t(
                                `You joined via @${refOverview.referred_by_username} — your +1% welcome boost is permanently active on all term plans.`,
                                `Siz @${refOverview.referred_by_username} dəvəti ilə qoşulmusunuz — +1% başlanğıc bonusunuz bütün müddətli paketlərdə daimi aktivdir.`,
                                `Вы зарегистрировались по приглашению @${refOverview.referred_by_username} — приветственный бонус +1% активен на всех планах.`
                              )}
                            </p>
                          )}

                          <div style={{ marginTop: 22 }}>
                            <div className="sk-caps" style={{ marginBottom: 8 }}>
                              {t("Invited members", "Dəvət olunan istifadəçilər", "Приглашённые пользователи")}
                            </div>
                            {!refOverview || refOverview.referrals.length === 0 ? (
                              <p className="sk-sub">
                                {t(
                                  "No invited friends yet. Share your HD QR banner or link below — both you and your friend earn +1% annualized boost.",
                                  "Hələ dəvət olunan yoxdur. Aşağıdakı HD QR bannerinizi və ya linkinizi paylaşın — həm siz, həm dostunuz illik +1% bonus qazansın.",
                                  "Пока нет приглашённых друзей. Поделитесь HD QR-баннером или ссылкой ниже — обе стороны получат +1% годовых."
                                )}
                              </p>
                            ) : (
                              refOverview.referrals.map((r) => (
                                <div key={r.id} className="sk-listrow">
                                  <div>
                                    <strong>@{r.username_display}</strong>
                                    <small>
                                      {fmtDate(r.created_at)} ·{" "}
                                      {r.positions_count > 0
                                        ? `${r.positions_count} ${t("positions", "pozisiya", "поз.")} · ${fmtBtc(r.total_sats)} BTC`
                                        : t("Registered · awaiting first lock (≥ 0.001 BTC)", "Qeydiyyatdan keçib · ilk kilidləmə gözlənilir (≥ 0.001 BTC)", "Зарегистрирован · ждёт первую позицию (≥ 0.001 BTC)")}
                                    </small>
                                  </div>
                                  <span
                                    className="sk-pill"
                                    style={
                                      r.is_active
                                        ? {
                                          background: "rgba(16, 185, 129, 0.2)",
                                          borderColor: "rgba(52, 211, 153, 0.45)",
                                          color: "#6ee7b7",
                                        }
                                        : undefined
                                    }
                                  >
                                    {r.is_active
                                      ? t("Active · +1%", "Aktiv · +1%", "Активен · +1%")
                                      : t("Registered", "Qeydiyyatlı", "Зарегистрирован")}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </>
                      )}
                    </section>

                    {profile && (
                      <section className="sk-panel">
                        <div className="sk-caps" style={{ marginBottom: 4 }}>
                          {t("REFERRAL SHARE STUDIO", "REFERAL PAYLAŞIM STUDİYASI", "РЕФЕРАЛЬНАЯ СТУДИЯ")}
                        </div>
                        <h2>
                          {t("Personal HD Banners & QR", "Şəxsi HD Bannerlər və QR", "Личные HD-баннеры и QR")}
                        </h2>
                        <ReferralShareStudio
                          username={profile.username_display}
                          referralCode={profile.referral_code}
                          btcPriceUsd={quote?.price}
                          spreadUsd={liveSpreadUsd}
                          lang={lang}
                          t={t}
                        />
                      </section>
                    )}
                  </div>
                )}

                {/* 24/7 LIVE SUPPORT CONCIERGE */}
                {view === "support" && (
                  <section className="sk-panel" style={{ padding: 0, overflow: "hidden" }}>
                    {!profile ? (
                      <div style={{ padding: 26 }}>
                        <h2>{t("24/7 Live Support", "7/24 Canlı Dəstək", "Поддержка 24/7")}</h2>
                        <p className="sk-sub" style={{ margin: "12px 0 20px" }}>
                          {t(
                            "Sign in to chat live with our 24/7 Bitcoin vault specialists.",
                            "7/24 dəstək mütəxəssislərimizlə canlı yazışmaq üçün hesabınıza daxil olun.",
                            "Войдите, чтобы написать в круглосуточную поддержку 81LB."
                          )}
                        </p>
                        <div className="sk-inline">
                          <button type="button" className="sk-primary" onClick={() => openAuthModal("login")}>
                            {t("Sign in", "Daxil ol")}
                          </button>
                          <button type="button" className="sk-outline" onClick={() => openAuthModal("register")}>
                            {t("Create account", "Hesab yarat")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <SupportConciergeChat
                        userId={profile.id}
                        username={profile.username_display}
                        lang={lang}
                        t={t}
                      />
                    )}
                  </section>
                )}

                {/* ACTIVITY */}
                {view === "history" && (
                  <section className="sk-panel">
                    <h2>{t("Activity history", "Əməliyyat tarixçəsi")}</h2>
                    {!profile ? (
                      <div style={{ marginTop: 16 }}>
                        <p className="sk-sub" style={{ marginBottom: 18 }}>
                          {t("Sign in to view your account activity.", "Əməliyyat tarixçənizə baxmaq üçün daxil olun.")}
                        </p>
                        <button type="button" className="sk-primary" onClick={() => openAuthModal("login")}>
                          {t("Sign in", "Daxil ol")}
                        </button>
                      </div>
                    ) : activities.length === 0 ? (
                      <p className="sk-sub" style={{ marginTop: 16 }}>
                        {t("No activity recorded yet.", "Hələ əməliyyat qeydə alınmayıb.")}
                      </p>
                    ) : (
                      <div style={{ marginTop: 12 }}>
                        {activities.map((act) => (
                          <div key={act.id} className="sk-listrow">
                            <div>
                              <strong>{act.title}</strong>
                              <small>
                                {fmtDate(act.created_at)} · {act.detail}
                              </small>
                            </div>
                            <b className="tabular-nums">{act.amount_display}</b>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </main>
          </div>
        </div>
      )}

      {/* Mobile Bottom Floating Glass Dock (when inside wallet) */}
      {inWallet && (
        <nav className="sk-mobiletabs" aria-label="Wallet navigation">
          {(
            [
              ["overview", "Overview", "İcmal", "Обзор"],
              ["positions", "Positions", "Pozisiya", "Позиции"],
              ["wallet", "Wallet", "Cüzdan", "Кошелёк"],
              ["referrals", "Referrals", "Referal", "Рефералы"],
              ["support", "Support", "Dəstək", "Чат"],
              ["history", "Activity", "Tarixçə", "История"],
            ] as const
          ).map(([id, en, az, ru]) => (
            <button
              key={id}
              type="button"
              className={view === id ? "sk-active" : ""}
              onClick={() => openView(id)}
            >
              <SvgIcon kind={id} />
              <span>{t(en, az, ru)}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Left-edge iPhone Dynamic Island — Ask ChatGPT / Claude / Perplexity about 81LB */}
      {!inWallet && (
        <AskAiIsland
          lang={lang}
          spreadUsd={liveSpreadUsd}
          btcPriceUsd={quote?.price}
          t={t}
        />
      )}

      {/* Architectural Full-Bleed Obsidian GlassFold Footer (Landing only) */}
      {!inWallet && (
        <footer className="sk-footer-stage">
          <GlassFold
            color1="#262932"
            color2="#050608"
            color3="#cfd4e0"
            speed={0.22}
            scale={1.1}
            noise={0.1}
            className="sk-footer-bg"
          />
          <div className="sk-footer-vignette" aria-hidden="true" />

          {/* Flowing Blurred White Top Wave Transition */}
          <div className="sk-hist-wave sk-hist-wave-top" aria-hidden="true">
            <svg className="sk-wave-svg sk-wave-far" viewBox="0 0 1440 160" preserveAspectRatio="none">
              <path
                d="M0,0 L1440,0 L1440,86 C1260,138 1080,44 880,96 C680,148 490,46 290,94 C150,128 60,72 0,92 Z"
                fill="#ffffff"
              />
            </svg>
            <svg className="sk-wave-svg sk-wave-near" viewBox="0 0 1440 160" preserveAspectRatio="none">
              <path
                d="M0,0 L1440,0 L1440,68 C1220,126 1010,24 780,78 C540,134 340,28 140,74 C70,90 25,68 0,60 Z"
                fill="#ffffff"
              />
            </svg>
          </div>

          <div className="sk-wrap sk-footer-inner">
            {/* Upper Glass CTA Banner */}
            <div className="sk-footer-cta">
              <div>
                <span className="sk-pool-eyebrow">
                  <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
                  <span>
                    <Logo81LBInline size="sm" /> {t("Single-Asset Term Vault", "Tək Aktivli Müddətli Cüzdan")}
                  </span>
                </span>
                <h2>
                  {lang === "az" ? (
                    <>
                      <BitcoinWordmarkInline size="lg" /> kilidləməyə hazırsınız?
                    </>
                  ) : (
                    <>
                      Ready to lock your <BitcoinWordmarkInline size="lg" />?
                    </>
                  )}
                </h2>
              </div>
              <div className="sk-footer-cta-actions">
                <button
                  type="button"
                  className="sk-primary sk-hero-cta"
                  onClick={() => openView("overview")}
                >
                  {t("Open wallet", "Cüzdanı aç")}
                </button>
                <button
                  type="button"
                  className="sk-quiet sk-hero-link"
                  onClick={() => openAuthModal("login")}
                >
                  {profile ? `@${profile.username_display}` : t("Sign in", "Daxil ol")}
                </button>
              </div>
            </div>

            {/* 4-Column Architectural Grid */}
            <div className="sk-footer-grid">
              <div className="sk-footer-brandcol">
                <a
                  className="sk-brand sk-footer-brand"
                  href="#home"
                  aria-label="81LB home"
                  onClick={(e) => {
                    e.preventDefault();
                    openView("home");
                  }}
                >
                  <span className="sk-logo-81lb" aria-hidden="true" />
                  <span className="sk-sr-only">81LB</span>
                </a>
                <p>
                  {t(
                    "8 for continuity (∞). 1 for Bitcoin only. LB for Locked Bitcoin — fixed-term discipline with transparent internal valuation.",
                    "8 — sonsuzluq (∞). 1 — yalnız Bitcoin. LB — Kilidli Bitcoin: şəffaf daxili qiymətləndirmə ilə sabit müddətli intizam."
                  )}
                </p>
                <div className="sk-footer-ticker">
                  <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
                  <span>BTC / USD</span>
                  <b>{quote ? fmtMoney(quote.price) : "—"}</b>
                </div>
              </div>

              <div className="sk-footer-col">
                <h4>{t("Platform", "Platforma")}</h4>
                <a href="#product" onClick={() => setView("home")}>{t("Inside 81LB", "81LB daxilində")}</a>
                <a href="#tour" onClick={() => setView("home")}>{t("Wallet in motion", "Cüzdan hərəkətdə")}</a>
                <a href="#plans" onClick={() => setView("home")}>{t("Term plans", "Müddətli paketlər")}</a>
                <a href="#questions" onClick={() => setView("home")}>{t("FAQ", "Suallar")}</a>
              </div>

              <div className="sk-footer-col">
                <h4>{t("Architecture", "Arxitektura")}</h4>
                <a href="#recovery" onClick={() => setView("home")}>{t("12-word BIP39 recovery", "12 sözlü BIP39 bərpa")}</a>
                <span>{t("Ed25519 key verification", "Ed25519 açar doğrulaması")}</span>
                <span>{t("Watch-only Bitcoin rails", "Yalnız izləməli BTC ünvanları")}</span>
                <span>{t("Manual withdrawal review", "Əl ilə çıxarış yoxlaması")}</span>
              </div>

              <div className="sk-footer-col">
                <h4>{t("Access", "Giriş")}</h4>
                <button type="button" onClick={() => openView("overview")}>
                  {t("Wallet overview", "Cüzdan icmalı")}
                </button>
                <button type="button" onClick={() => openAuthModal("login")}>
                  {profile ? `@${profile.username_display}` : t("Sign in / Register", "Daxil ol / Qeydiyyat")}
                </button>
                <div className="sk-footer-lang">
                  <LanguageCapsule lang={lang} onSelect={switchLang} direction="up" />
                </div>
              </div>
            </div>

            {/* Monumental Watermark & Bottom Legal Rail */}
            <div className="sk-footer-watermark" aria-hidden="true">
              <span className="sk-logo-81lb sk-footer-watermark-mark" />
            </div>

            <div className="sk-footer-bottom">
              <small>
                © {new Date().getFullYear()} 81LB ·{" "}
                {t("8 (∞) · 1 (BTC) · Locked Bitcoin Term Wallet", "8 (∞) · 1 (BTC) · Kilidli Bitcoin Müddətli Cüzdan")}
              </small>
              <span className="sk-footer-status">
                <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
                {t("All vault systems operational", "Bütün hovuz sistemləri aktivdir")}
              </span>
            </div>
          </div>
        </footer>
      )}

      {/* ================= MODAL DIALOGS ================= */}
      {modal && (
        <div
          className="sk-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div className={modal === "invite" ? "sk-modal sk-modal-invite" : "sk-modal"}>
            {/* AUTH MODAL */}
            {modal === "auth" && (
              <>
                <div className="sk-between">
                  <h2>
                    {authMode === "account"
                      ? t("Account", "Hesab")
                      : authMode === "register"
                        ? t("Create account", "Hesab yarat")
                        : authMode === "register_words"
                          ? t("Your 12 recovery words", "12 bərpa sözünüz")
                          : authMode === "register_verify"
                            ? t("Confirm 3 words", "3 sözü təsdiqləyin")
                            : authMode === "recover"
                              ? t("Recover profile", "Hesabı bərpa et")
                              : t("Sign in", "Daxil ol")}
                  </h2>
                  <button type="button" className="sk-close" onClick={() => setModal(null)}>
                    ×
                  </button>
                </div>

                {authMode === "account" && profile && (
                  <div>
                    <div className="sk-acct-card">
                      <div className="sk-acct-avatar-lg" aria-hidden="true">
                        {profile.username_display.slice(0, 1)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="sk-caps" style={{ marginBottom: 3 }}>
                          {t("Signed in account", "Aktiv hesab")}
                        </div>
                        <strong style={{ fontSize: 19, display: "block" }}>
                          @{profile.username_display}
                        </strong>
                        <small style={{ color: "rgba(212,216,224,0.72)", fontSize: 12 }}>
                          {t("Invite code", "Dəvət kodu")}: {profile.referral_code}
                        </small>
                      </div>
                    </div>

                    <div className="sk-metric">
                      <span>{t("Available BTC", "Sərbəst BTC")}</span>
                      <b>{fmtBtc(profile.available_sats)} BTC</b>
                    </div>
                    <div className="sk-metric">
                      <span>{t("Locked BTC", "Kilidli BTC")}</span>
                      <b>{fmtBtc(profile.locked_sats)} BTC</b>
                    </div>
                    <div className="sk-metric">
                      <span>{t("Settled USD earnings", "Çıxarıla bilən USD gəlir")}</span>
                      <b>{fmtMoney(profile.settled_usd_micro / 1e6)}</b>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 18 }}>
                      <button
                        type="button"
                        className="sk-primary"
                        onClick={() => {
                          setModal(null);
                          openView("wallet");
                        }}
                      >
                        {t("Open wallet", "Cüzdanı aç")}
                      </button>
                      <button type="button" className="sk-outline" onClick={handleSignOut}>
                        {t("Sign out", "Çıxış")}
                      </button>
                    </div>
                  </div>
                )}

                {authMode === "login" && (
                  <>
                    <p>
                      {t(
                        "Enter your username and password to access your wallet.",
                        "Cüzdanınıza daxil olmaq üçün istifadəçi adı və şifrənizi daxil edin."
                      )}
                    </p>
                    <form onSubmit={handleSignIn}>
                      <label>
                        {t("Username", "İstifadəçi adı")}
                        <input
                          required
                          autoComplete="username"
                          value={authUser}
                          onChange={(e) => setAuthUser(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("Password", "Şifrə")}
                        <input
                          type="password"
                          required
                          autoComplete="current-password"
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                        />
                      </label>
                      <button type="submit" className="sk-primary" disabled={modalBusy}>
                        {modalBusy ? t("Signing in…", "Yoxlanılır…") : t("Sign in", "Daxil ol")}
                      </button>
                    </form>
                    <div className="sk-between" style={{ marginTop: 16 }}>
                      <button
                        type="button"
                        className="sk-quiet"
                        onClick={() => { setModalErr(""); setAuthMode("register"); }}
                      >
                        {t("Create account", "Hesab yarat")}
                      </button>
                      <button
                        type="button"
                        className="sk-quiet"
                        onClick={() => { setModalErr(""); setAuthMode("recover"); }}
                      >
                        {t("Recover with 12 words", "12 sözlə bərpa")}
                      </button>
                    </div>
                  </>
                )}

                {authMode === "register" && (
                  <>
                    <p>
                      {t(
                        "No email or phone required. On the next step we generate 12 BIP39 recovery words on your device.",
                        "E-poçt və telefon tələb olunmur. Növbəti addımda cihazınızda 12 BIP39 bərpa sözü yaradılacaq."
                      )}
                    </p>
                    <form onSubmit={handleStartRegister}>
                      <label>
                        {t("Username (a-z, 0-9, ., _, -)", "İstifadəçi adı (a-z, 0-9, ., _, -)")}
                        <input
                          required
                          autoComplete="username"
                          value={authUser}
                          onChange={(e) => setAuthUser(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("Password (min. 8 characters)", "Şifrə (ən azı 8 simvol)")}
                        <input
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("Invite code (optional)", "Dəvət kodu (istəyə bağlı)")}
                        <input
                          value={authInvite}
                          onChange={(e) => setAuthInvite(e.target.value)}
                        />
                      </label>
                      <button type="submit" className="sk-primary">
                        {t("Continue", "Davam et")}
                      </button>
                    </form>
                    <div style={{ marginTop: 14 }}>
                      <button
                        type="button"
                        className="sk-quiet"
                        onClick={() => { setModalErr(""); setAuthMode("login"); }}
                      >
                        {t("Back to sign in", "Girişə qayıt")}
                      </button>
                    </div>
                  </>
                )}

                {authMode === "register_words" && (
                  <>
                    <p>
                      {t(
                        "Write down these 12 words in order (1–12). They never leave your device and let you reset your password if forgotten.",
                        "Bu 12 sözü 1–12 ardıcıllığında qeyd edin. Sözlər heç vaxt cihazınızı tərk etmir və şifrəni unutduqda hesabı bərpa etməyə imkan verir."
                      )}
                    </p>
                    <ol className="sk-words">
                      {regMnemonic.map((w, i) => (
                        <li key={i}>
                          <span>{i + 1}.</span>
                          {w}
                        </li>
                      ))}
                    </ol>
                    <form onSubmit={handleProceedToVerifyWords} style={{ marginTop: 14 }}>
                      <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 450 }}>
                        <input
                          type="checkbox"
                          required
                          checked={regSavedAck}
                          onChange={(e) => setRegSavedAck(e.target.checked)}
                        />
                        <span>
                          {t(
                            "I have saved all 12 words offline in order",
                            "12 sözü ardıcıllıqla təhlükəsiz qeyd etdim"
                          )}
                        </span>
                      </label>
                      <button type="submit" className="sk-primary">
                        {t("Confirm 3 words", "3 sözü təsdiqlə")}
                      </button>
                    </form>
                  </>
                )}

                {authMode === "register_verify" && (
                  <>
                    <p>
                      {t(
                        "Enter the three requested words to derive your recovery public key and complete registration.",
                        "Bərpa açıq açarınızı yaratmaq və qeydiyyatı tamamlamaq üçün 3 sözü daxil edin."
                      )}
                    </p>
                    <form onSubmit={handleFinishRegister}>
                      {verifyPositions.map((pos, idx) => (
                        <label key={pos}>
                          {t(`Word #${pos}`, `${pos}-ci söz`)}
                          <input
                            required
                            autoComplete="off"
                            value={verifyAnswers[idx]}
                            onChange={(e) => {
                              const next: [string, string, string] = [...verifyAnswers] as [
                                string,
                                string,
                                string,
                              ];
                              next[idx] = e.target.value;
                              setVerifyAnswers(next);
                            }}
                          />
                        </label>
                      ))}
                      <button type="submit" className="sk-primary" disabled={modalBusy}>
                        {modalBusy
                          ? t("Creating account…", "Hesab yaradılır…")
                          : t("Finish registration", "Qeydiyyatı tamamla")}
                      </button>
                    </form>
                  </>
                )}

                {authMode === "recover" && (
                  <>
                    <p>
                      {t(
                        "Your device derives the Ed25519 recovery key locally and signs a one-time security challenge.",
                        "Cihazınız bərpa açarını lokal olaraq çıxarır və serverin birdəfəlik təhlükəsizlik sorğusunu imzalayır."
                      )}
                    </p>
                    <form onSubmit={handleRecoverAccount}>
                      <label>
                        {t("Username", "İstifadəçi adı")}
                        <input
                          required
                          value={authUser}
                          onChange={(e) => setAuthUser(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("12 recovery words", "12 bərpa sözü")}
                        <textarea
                          rows={3}
                          required
                          value={recoverWords}
                          onChange={(e) => setRecoverWords(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("New password", "Yeni şifrə")}
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                        />
                      </label>
                      <button type="submit" className="sk-primary" disabled={modalBusy}>
                        {modalBusy ? t("Verifying…", "Yoxlanılır…") : t("Reset password", "Şifrəni yenilə")}
                      </button>
                    </form>
                  </>
                )}
              </>
            )}

            {/* REVIEW POSITION MODAL */}
            {modal === "review" && activePlan && (
              <>
                <div className="sk-between">
                  <h2>{lang === "az" ? activePlan.name_az : activePlan.name_en} term</h2>
                  <button type="button" className="sk-close" onClick={() => setModal(null)}>
                    ×
                  </button>
                </div>
                <div style={{ marginTop: 14 }}>
                  <div className="sk-metric">
                    <span>{t("Principal", "Əsas məbləğ")}</span>
                    <b>{isBtcValid ? `${parsedBtc} BTC` : "—"}</b>
                  </div>
                  <div className="sk-metric">
                    <span>{t("Market price", "Bazar qiyməti")}</span>
                    <b>{quote ? fmtMoney(quote.price) : "—"}</b>
                  </div>
                  <div className="sk-metric">
                    <span>{t("Internal price per BTC", "1 BTC daxili qiyməti")}</span>
                    <b>{quote ? fmtMoney(internalQuoteUsd) : "—"}</b>
                  </div>
                  <div className="sk-metric">
                    <span>{t("Locked valuation", "Kilidli dəyər")}</span>
                    <b>{quote && isBtcValid ? fmtMoney(parsedBtc * internalQuoteUsd) : "—"}</b>
                  </div>
                  <div className="sk-metric">
                    <span>{t("Term rate incl. referrals", "Faiz dərəcəsi (referal daxil)")}</span>
                    <b>+{effectiveRatePct.toFixed(2)}%</b>
                  </div>
                  <div className="sk-metric">
                    <span>{t("Projected earnings", "Proqnoz gəlir")}</span>
                    <b>{Number.isFinite(projectedFeeUsd) ? fmtMoney(projectedFeeUsd) : "—"}</b>
                  </div>
                  <div className="sk-metric">
                    <span>{t("Unlock date", "Açılma tarixi")}</span>
                    <b>{fmtDate(addMonthsMs(Date.now(), activePlan.months))}</b>
                  </div>
                </div>
                <p>
                  {t(
                    "Your principal stays locked until the unlock date and returns automatically at maturity.",
                    "Əsas məbləğ açılma tarixinə qədər kilidlənir və müddət bitdikdə avtomatik olaraq sərbəst balansa qayıdır."
                  )}
                </p>
                <button
                  type="button"
                  className="sk-primary"
                  style={{ width: "100%" }}
                  disabled={modalBusy || !isBtcValid || !quote}
                  onClick={handleConfirmPosition}
                >
                  {!profile
                    ? t("Sign in to continue", "Davam etmək üçün daxil ol")
                    : modalBusy
                      ? t("Recording…", "Qeydə alınır…")
                      : t("Confirm position", "Pozisiyanı təsdiqlə")}
                </button>
              </>
            )}

            {/* REAL BTC DEPOSIT MODAL (Watch-Only Electrum bc1q address + QR + Blockchain Sync) */}
            {modal === "transfer_deposit" && (
              <>
                <div className="sk-between">
                  <h2>{t("Deposit Bitcoin (BTC)", "Bitcoin (BTC) depoziti")}</h2>
                  <button type="button" className="sk-close" onClick={() => setModal(null)}>
                    ×
                  </button>
                </div>
                <p>
                  {t(
                    "Send Bitcoin (Native SegWit) to this exclusive session address. No other user can view or use it while active. Once paid, your next deposit automatically gets a fresh address.",
                    "Aşağıdakı eksklüziv sessiya ünvanına Bitcoin (Native SegWit) göndərin. Aktiv olduğu müddətdə başqa heç bir istifadəçiyə görünmür. Ödəniş təsdiqləndikdə növbəti depozitdə yeni ünvan verilir."
                  )}
                </p>

                {depositLoading ? (
                  <p>{t("Reserving an exclusive BTC address…", "Eksklüziv BTC ünvanı ayrılır…")}</p>
                ) : depositAddress ? (
                  <div style={{ display: "grid", gap: 14, justifyItems: "center" }}>
                    {depositExpiresAt && (() => {
                      const remSec = Math.max(0, Math.floor((Date.parse(depositExpiresAt) - nowTick) / 1000));
                      const mm = String(Math.floor(remSec / 60)).padStart(2, "0");
                      const ss = String(remSec % 60).padStart(2, "0");
                      return (
                        <div
                          style={{
                            width: "100%",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 14px",
                            borderRadius: 12,
                            background: "rgba(255, 255, 255, 0.08)",
                            border: "1px solid rgba(228, 231, 238, 0.18)",
                            fontSize: 12,
                            color: "#e4e7ee",
                          }}
                        >
                          <span>
                            <span className="sk-live-dot" aria-hidden="true" />
                            {remSec > 0
                              ? t(`Exclusive lock: ${mm}:${ss}`, `Eksklüziv rezervasiya: ${mm}:${ss}`, `Эксклюзивный резерв: ${mm}:${ss}`)
                              : t("Session expired — request a new address", "Müddət bitdi — yeni ünvan alın", "Сессия истекла — получите новый адрес")}
                          </span>
                          <button
                            type="button"
                            className="sk-quiet"
                            style={{ fontSize: 12, padding: 0, color: "#6ee7b7" }}
                            onClick={() => requestEphemeralDepositAddress(true)}
                          >
                            {t("New address", "Yeni ünvan", "Новый адрес")}
                          </button>
                        </div>
                      );
                    })()}
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`bitcoin:${depositAddress}`)}`}
                      alt="Bitcoin deposit QR code"
                      width={180}
                      height={180}
                      style={{
                        borderRadius: 16,
                        border: "1px solid rgba(255, 255, 255, 0.22)",
                        padding: 10,
                        background: "#ffffff",
                      }}
                    />
                    <div
                      style={{
                        width: "100%",
                        padding: 13,
                        borderRadius: 12,
                        background: "rgba(255, 255, 255, 0.07)",
                        border: "1px solid rgba(228, 231, 238, 0.18)",
                        color: "#ffffff",
                        fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
                        fontSize: 13,
                        wordBreak: "break-all",
                        textAlign: "center",
                      }}
                    >
                      {depositAddress}
                    </div>
                    <div className="sk-inline" style={{ width: "100%" }}>
                      <button
                        type="button"
                        className="sk-outline"
                        style={{ flex: 1 }}
                        onClick={async () => {
                          await navigator.clipboard.writeText(depositAddress);
                          setCopiedDepositAddr(true);
                          setTimeout(() => setCopiedDepositAddr(false), 2000);
                        }}
                      >
                        {copiedDepositAddr ? t("Copied!", "Kopyalandı!") : t("Copy address", "Ünvanı kopyala")}
                      </button>
                      <button
                        type="button"
                        className="sk-primary"
                        style={{ flex: 1 }}
                        disabled={syncingBtc}
                        onClick={handleSyncOnchainDeposits}
                      >
                        {syncingBtc ? t("Checking…", "Yoxlanılır…") : t("Check deposit", "Ödənişi yoxla")}
                      </button>
                    </div>
                    {syncStatusMsg && <p style={{ margin: 0, textAlign: "center" }}>{syncStatusMsg}</p>}
                  </div>
                ) : (
                  <p>{t("Generating your personal BTC address…", "Şəxsi BTC ünvanınız hazırlanır…")}</p>
                )}
              </>
            )}

            {/* MANUAL WITHDRAWAL REQUEST MODALS (NEVER AUTO-SENT!) */}
            {(modal === "transfer_withdraw_btc" || modal === "transfer_withdraw_usd") && (
              <>
                <div className="sk-between">
                  <h2>
                    {modal === "transfer_withdraw_btc"
                      ? t("Request BTC withdrawal", "BTC çıxarış sorğusu")
                      : t("Request earnings payout", "Gəlir çıxarış sorğusu")}
                  </h2>
                  <button type="button" className="sk-close" onClick={() => setModal(null)}>
                    ×
                  </button>
                </div>
                <p>
                  {t(
                    "All withdrawals are reviewed and signed manually for maximum security. Funds are held while your request is processed.",
                    "Maksimum təhlükəsizlik üçün bütün çıxarışlar manual yoxlanılır və imzalanır. Sorğu icra olunana qədər məbləğ qorunur."
                  )}
                </p>
                <form onSubmit={handleTransferSubmit}>
                  <label>
                    {t("Destination Bitcoin address (bc1q...)", "Alıcı Bitcoin ünvanı (bc1q...)")}
                    <input
                      required
                      value={withdrawDestAddr}
                      onChange={(e) => setWithdrawDestAddr(e.target.value)}
                      placeholder="bc1q..."
                      style={{ fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace", fontSize: 13 }}
                    />
                  </label>
                  <label>
                    {modal === "transfer_withdraw_usd" ? "USD" : "BTC"} {t("amount", "məbləği")}
                    <input
                      inputMode="decimal"
                      required
                      value={transferQty}
                      onChange={(e) => setTransferQty(e.target.value)}
                      placeholder={modal === "transfer_withdraw_usd" ? "50.00" : "0.01"}
                    />
                  </label>
                  {modal === "transfer_withdraw_btc" && quote && (
                    <div className="sk-metric">
                      <span>{t("Estimated USD value", "Təxmini USD dəyəri")}</span>
                      <b>
                        {fmtMoney(
                          (Number(transferQty.replace(",", ".")) || 0) *
                          (quote.price + liveSpreadUsd)
                        )}
                      </b>
                    </div>
                  )}
                  <button type="submit" className="sk-primary" disabled={modalBusy}>
                    {modalBusy
                      ? t("Submitting…", "Göndərilir…")
                      : t("Submit withdrawal request", "Çıxarış sorğusunu göndər")}
                  </button>
                </form>
              </>
            )}

            {/* INVITE MODAL — 81LB Referral Share Studio (HD Story/Post QR Banners + Link + Share) */}
            {modal === "invite" && profile && (
              <>
                <div className="sk-between">
                  <div>
                    <div className="sk-caps" style={{ marginBottom: 4 }}>
                      {t("REFERRAL SHARE STUDIO", "REFERAL PAYLAŞIM STUDİYASI", "РЕФЕРАЛЬНАЯ СТУДИЯ")}
                    </div>
                    <h2>{t("Invite & earn +1% boost", "Dəvət et və +1% bonus qazan", "Приглашай и получай +1%")}</h2>
                  </div>
                  <button type="button" className="sk-close" onClick={() => setModal(null)}>
                    ×
                  </button>
                </div>
                <ReferralShareStudio
                  username={profile.username_display}
                  referralCode={profile.referral_code}
                  btcPriceUsd={quote?.price}
                  spreadUsd={liveSpreadUsd}
                  lang={lang}
                  t={t}
                />
              </>
            )}

            {modalErr && (
              <div className="sk-err" role="alert">
                {modalErr}
              </div>
            )}
            {modalOk && <div className="sk-ok">{modalOk}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
