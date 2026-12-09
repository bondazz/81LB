"use client";

import { useEffect, useMemo, useRef } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Lang } from "@/lib/i18n";

interface TrafficTrackerProps {
  lang: Lang;
  view: string;
}

function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "";
  const key = "81lb_presence_sid";
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing && existing.length >= 12) return existing;
    const fresh =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export default function TrafficTracker({ lang, view }: TrafficTrackerProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const sidRef = useRef<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!sidRef.current) sidRef.current = getOrCreateSessionId();

    const sendBeat = (isPageview: boolean) => {
      if (document.hidden && !isPageview) return;
      const path = window.location.pathname || "/";
      const device = window.innerWidth <= 900 ? "mobile" : "desktop";
      supabase
        .rpc("record_site_heartbeat", {
          p_session_id: sidRef.current,
          p_path: path,
          p_lang: lang,
          p_device: device,
          p_is_pageview: isPageview,
        })
        .then(() => {}, () => {});
    };

    // Immediate pageview ping
    sendBeat(true);

    // Keep live online status accurate every 30 seconds while tab is visible
    const timer = setInterval(() => sendBeat(false), 30_000);
    const onVis = () => {
      if (!document.hidden) sendBeat(false);
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [supabase, lang, view]);

  return null;
}
