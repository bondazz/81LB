"use client";

import React from "react";

export interface OnlineSessionItem {
  session_id: string;
  username: string | null;
  current_path: string;
  lang: string;
  device_type: "mobile" | "desktop";
  pageviews: number;
  last_seen_at: string;
}

export interface TrafficStatsData {
  live_online: number;
  live_signed_in: number;
  live_guests: number;
  live_mobile: number;
  live_desktop: number;
  daily_visitors: number;
  daily_pageviews: number;
  monthly_visitors: number;
  monthly_pageviews: number;
  yearly_visitors: number;
  yearly_pageviews: number;
  online_sessions: OnlineSessionItem[];
  lang_breakdown: Array<{ lang: string; visitors: number }>;
  page_breakdown: Array<{ path: string; visitors: number }>;
  computed_at: string;
}

function fmtAgo(iso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 5) return "Just now";
  if (sec < 60) return `${sec}s ago`;
  return `${Math.floor(sec / 60)}m ago`;
}

export function TrafficKpiStrip({
  stats,
  onOpenFullTab,
}: {
  stats: TrafficStatsData | null;
  onOpenFullTab?: () => void;
}) {
  return (
    <section className="adm-card" style={{ marginBottom: 18 }}>
      <div className="adm-card-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
          <h2>Live Website Traffic (Baku Time)</h2>
        </div>
        {onOpenFullTab && (
          <button type="button" className="adm-btn-outline" onClick={onOpenFullTab}>
            Live visitors detail
          </button>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 12,
        }}
      >
        <div className="adm-kpi" style={{ margin: 0 }}>
          <div className="adm-kpi-label">LIVE ONLINE NOW</div>
          <div className="adm-kpi-value" style={{ color: "#6ee7b7" }}>
            {stats ? stats.live_online.toLocaleString("en-US") : "—"}
          </div>
          <div className="adm-kpi-sub">
            {stats
              ? `${stats.live_signed_in} signed in · ${stats.live_guests} guests · ${stats.live_mobile} mobile`
              : "Active in last 75s"}
          </div>
        </div>

        <div className="adm-kpi" style={{ margin: 0 }}>
          <div className="adm-kpi-label">DAILY (TODAY)</div>
          <div className="adm-kpi-value">
            {stats ? stats.daily_visitors.toLocaleString("en-US") : "—"}
          </div>
          <div className="adm-kpi-sub">
            {stats ? `${stats.daily_pageviews.toLocaleString("en-US")} pageviews today` : "Asia/Baku day"}
          </div>
        </div>

        <div className="adm-kpi" style={{ margin: 0 }}>
          <div className="adm-kpi-label">MONTHLY (THIS MONTH)</div>
          <div className="adm-kpi-value">
            {stats ? stats.monthly_visitors.toLocaleString("en-US") : "—"}
          </div>
          <div className="adm-kpi-sub">
            {stats ? `${stats.monthly_pageviews.toLocaleString("en-US")} pageviews this month` : "Current calendar month"}
          </div>
        </div>

        <div className="adm-kpi" style={{ margin: 0 }}>
          <div className="adm-kpi-label">YEARLY (THIS YEAR)</div>
          <div className="adm-kpi-value">
            {stats ? stats.yearly_visitors.toLocaleString("en-US") : "—"}
          </div>
          <div className="adm-kpi-sub">
            {stats ? `${stats.yearly_pageviews.toLocaleString("en-US")} pageviews this year` : "Current calendar year"}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function AdminTrafficPanel({
  stats,
  onRefresh,
}: {
  stats: TrafficStatsData | null;
  onRefresh: () => void;
}) {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <TrafficKpiStrip stats={stats} />

      <div className="adm-grid-2">
        {/* Top Active Pages Today */}
        <section className="adm-card">
          <div className="adm-card-head">
            <h2>Top Pages Today</h2>
            <button type="button" className="adm-btn-outline" onClick={onRefresh}>
              Refresh
            </button>
          </div>
          {!stats || stats.page_breakdown.length === 0 ? (
            <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.72)" }}>No page traffic recorded yet today.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Path</th>
                    <th>Unique Visitors</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {stats.page_breakdown.map((p) => (
                    <tr key={p.path}>
                      <td className="adm-mono">{p.path}</td>
                      <td><strong>{p.visitors.toLocaleString("en-US")}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Top Languages This Month */}
        <section className="adm-card">
          <div className="adm-card-head">
            <h2>Languages This Month</h2>
          </div>
          {!stats || stats.lang_breakdown.length === 0 ? (
            <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.72)" }}>No language data recorded yet.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Language</th>
                    <th>Visitors</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {stats.lang_breakdown.map((l) => (
                    <tr key={l.lang}>
                      <td><strong style={{ textTransform: "uppercase" }}>{l.lang}</strong></td>
                      <td><strong>{l.visitors.toLocaleString("en-US")}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Currently Online Visitors Table */}
      <section className="adm-card">
        <div className="adm-card-head">
          <h2>Currently Online Visitors ({stats?.online_sessions.length ?? 0})</h2>
          <span style={{ fontSize: 12, color: "rgba(212, 216, 224, 0.68)" }}>
            Auto-refreshes every 10s
          </span>
        </div>
        {!stats || stats.online_sessions.length === 0 ? (
          <p style={{ fontSize: 13, color: "rgba(212, 216, 224, 0.72)" }}>
            No active visitors detected in the last 75 seconds.
          </p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th>Current Page</th>
                  <th>Lang</th>
                  <th>Device</th>
                  <th>Views</th>
                  <th>Last Ping</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {stats.online_sessions.map((s) => (
                  <tr key={s.session_id}>
                    <td>
                      {s.username ? (
                        <strong>@{s.username}</strong>
                      ) : (
                        <span style={{ color: "rgba(212, 216, 224, 0.76)" }}>
                          Guest · {s.session_id.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td className="adm-mono">{s.current_path}</td>
                    <td style={{ textTransform: "uppercase" }}>{s.lang}</td>
                    <td>
                      <span className="adm-pill adm-pill-gray">{s.device_type}</span>
                    </td>
                    <td>{s.pageviews}</td>
                    <td style={{ color: "#6ee7b7" }}>{fmtAgo(s.last_seen_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
