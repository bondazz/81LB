"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { SUPPORT_AGENTS, pickRandomOnlineAgent } from "@/lib/support-agents";

interface AdminSupportConv {
  id: string;
  user_id: string;
  status: "OPEN" | "RESOLVED";
  assigned_agent_id: string | null;
  assigned_agent_name: string | null;
  assigned_agent_role: string | null;
  assigned_agent_avatar: string | null;
  unread_admin: number;
  unread_user: number;
  last_message_preview: string | null;
  last_message_at: string;
}

interface AdminSupportMsg {
  id: string;
  conversation_id: string;
  sender_role: "USER" | "AGENT" | "SYSTEM";
  sender_name: string;
  sender_avatar: string | null;
  body: string;
  created_at: string;
}

interface AdminSupportInboxProps {
  usernameById: Map<string, string>;
  onUnreadCountChange?: (count: number) => void;
}

function fmtShortTime(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function AdminSupportInbox({
  usernameById,
  onUnreadCountChange,
}: AdminSupportInboxProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [convs, setConvs] = useState<AdminSupportConv[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AdminSupportMsg[]>([]);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    const { data } = await supabase
      .from("support_conversations")
      .select("*")
      .order("last_message_at", { ascending: false })
      .limit(100);

    const list = (data ?? []) as AdminSupportConv[];
    setConvs(list);
    setLoading(false);

    const unreadTotal = list.reduce((s, c) => s + (c.unread_admin || 0), 0);
    onUnreadCountChange?.(unreadTotal);

    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  }, [supabase, selectedId, onUnreadCountChange]);

  const loadMessages = useCallback(
    async (convId: string) => {
      const { data } = await supabase
        .from("support_messages")
        .select("*")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: true });

      setMessages((data ?? []) as AdminSupportMsg[]);

      // Clear admin unread count when opened
      const current = convs.find((c) => c.id === convId);
      if (current && current.unread_admin > 0) {
        await supabase
          .from("support_conversations")
          .update({ unread_admin: 0 })
          .eq("id", convId);
        setConvs((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unread_admin: 0 } : c))
        );
      }
    },
    [supabase, convs]
  );

  useEffect(() => {
    loadConversations();
    const timer = setInterval(() => {
      if (!document.hidden) loadConversations();
    }, 4000);
    return () => clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    loadMessages(selectedId);
    const timer = setInterval(() => {
      if (!document.hidden && selectedId) loadMessages(selectedId);
    }, 4000);
    return () => clearInterval(timer);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  const activeConv = convs.find((c) => c.id === selectedId) ?? null;

  async function handleAssignAgent(agentId: string) {
    if (!activeConv) return;
    const ag = SUPPORT_AGENTS.find((a) => a.id === agentId);
    if (!ag) return;
    await supabase
      .from("support_conversations")
      .update({
        assigned_agent_id: ag.id,
        assigned_agent_name: ag.name,
        assigned_agent_role: ag.role,
        assigned_agent_avatar: ag.avatar,
        updated_at: new Date().toISOString(),
      })
      .eq("id", activeConv.id);
    setConvs((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              assigned_agent_id: ag.id,
              assigned_agent_name: ag.name,
              assigned_agent_role: ag.role,
              assigned_agent_avatar: ag.avatar,
            }
          : c
      )
    );
  }

  async function handleToggleStatus() {
    if (!activeConv) return;
    const nextStatus = activeConv.status === "OPEN" ? "RESOLVED" : "OPEN";
    await supabase
      .from("support_conversations")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", activeConv.id);
    setConvs((prev) =>
      prev.map((c) => (c.id === activeConv.id ? { ...c, status: nextStatus } : c))
    );
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    const body = reply.trim();
    if (!activeConv || !body || sending) return;
    setSending(true);
    setReply("");
    try {
      let agentName = activeConv.assigned_agent_name;
      let agentAvatar = activeConv.assigned_agent_avatar;
      let agentId = activeConv.assigned_agent_id;
      let agentRole = activeConv.assigned_agent_role;

      if (!agentName) {
        const chosen = pickRandomOnlineAgent(new Date());
        agentId = chosen.id;
        agentName = chosen.name;
        agentRole = chosen.role;
        agentAvatar = chosen.avatar;
      }

      const { data: msg } = await supabase
        .from("support_messages")
        .insert({
          conversation_id: activeConv.id,
          sender_role: "AGENT",
          sender_name: agentName,
          sender_avatar: agentAvatar,
          body,
        })
        .select("*")
        .single();

      await supabase
        .from("support_conversations")
        .update({
          assigned_agent_id: agentId,
          assigned_agent_name: agentName,
          assigned_agent_role: agentRole,
          assigned_agent_avatar: agentAvatar,
          unread_admin: 0,
          unread_user: (activeConv.unread_user || 0) + 1,
          last_message_preview: body.slice(0, 120),
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", activeConv.id);

      if (msg) {
        setMessages((prev) => [...prev, msg as AdminSupportMsg]);
      }
      loadConversations();
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="adm-card" style={{ padding: 0, overflow: "hidden" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(250px, 310px) minmax(0, 1fr)",
          minHeight: 560,
          maxHeight: "calc(100dvh - 170px)",
        }}
      >
        {/* Left: Conversations List */}
        <div
          style={{
            borderRight: "1px solid rgba(228, 231, 238, 0.14)",
            overflowY: "auto",
            background: "rgba(0, 0, 0, 0.22)",
          }}
        >
          <div
            style={{
              padding: "16px 18px",
              borderBottom: "1px solid rgba(228, 231, 238, 0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <strong style={{ fontSize: 15, color: "#ffffff" }}>
              Live Support Chats ({convs.length})
            </strong>
          </div>

          {loading ? (
            <p style={{ padding: 18, color: "rgba(212,216,224,0.7)", fontSize: 13 }}>
              Loading…
            </p>
          ) : convs.length === 0 ? (
            <p style={{ padding: 18, color: "rgba(212,216,224,0.7)", fontSize: 13 }}>
              No user support conversations yet.
            </p>
          ) : (
            convs.map((c) => {
              const uname = usernameById.get(c.user_id) ?? c.user_id.slice(0, 8);
              const isSel = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "14px 16px",
                    border: 0,
                    borderBottom: "1px solid rgba(228, 231, 238, 0.09)",
                    background: isSel ? "rgba(255, 255, 255, 0.11)" : "transparent",
                    color: "#ffffff",
                    cursor: "pointer",
                    display: "grid",
                    gap: 5,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>@{uname}</strong>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {c.unread_admin > 0 && (
                        <span
                          style={{
                            background: "#ef4444",
                            color: "#ffffff",
                            fontSize: 11,
                            fontWeight: 700,
                            borderRadius: 999,
                            padding: "2px 7px",
                          }}
                        >
                          {c.unread_admin}
                        </span>
                      )}
                      <span
                        className={`adm-pill ${
                          c.status === "OPEN" ? "adm-pill-amber" : "adm-pill-green"
                        }`}
                        style={{ fontSize: 10, padding: "2px 7px" }}
                      >
                        {c.status}
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: "rgba(212,216,224,0.74)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {c.last_message_preview || "New conversation"}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, color: "rgba(212,216,224,0.56)" }}>
                    <span>{c.assigned_agent_name ? `Agent: ${c.assigned_agent_name}` : "Unassigned"}</span>
                    <span>{fmtShortTime(c.last_message_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Active Conversation Thread */}
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          {!activeConv ? (
            <div style={{ flex: 1, display: "grid", placeItems: "center", color: "rgba(212,216,224,0.68)", fontSize: 14 }}>
              Select a conversation from the left.
            </div>
          ) : (
            <>
              {/* Thread Top Bar */}
              <div
                style={{
                  padding: "14px 18px",
                  borderBottom: "1px solid rgba(228, 231, 238, 0.14)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                  background: "rgba(255,255,255,0.03)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {activeConv.assigned_agent_avatar && (
                    <img
                      src={activeConv.assigned_agent_avatar}
                      alt={activeConv.assigned_agent_name || "Agent"}
                      style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", border: "1px solid rgba(228,231,238,0.28)" }}
                    />
                  )}
                  <div>
                    <strong style={{ fontSize: 15, color: "#ffffff" }}>
                      @{usernameById.get(activeConv.user_id) ?? activeConv.user_id.slice(0, 8)}
                    </strong>
                    <div style={{ fontSize: 12, color: "rgba(212,216,224,0.72)" }}>
                      Assigned specialist: {activeConv.assigned_agent_name || "Automatic"}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <select
                    className="adm-select"
                    value={activeConv.assigned_agent_id || ""}
                    onChange={(e) => handleAssignAgent(e.target.value)}
                    aria-label="Assign specialist"
                  >
                    <option value="">Assign specialist…</option>
                    {SUPPORT_AGENTS.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.name} ({ag.gender === "female" ? "F" : "M"})
                      </option>
                    ))}
                  </select>
                  <button type="button" className="adm-btn-outline" onClick={handleToggleStatus}>
                    {activeConv.status === "OPEN" ? "Mark Resolved" : "Reopen"}
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                {messages.map((m) => {
                  if (m.sender_role === "SYSTEM") {
                    return (
                      <div key={m.id} style={{ alignSelf: "center", fontSize: 11.5, color: "rgba(212,216,224,0.72)", background: "rgba(255,255,255,0.06)", padding: "5px 12px", borderRadius: 999 }}>
                        {m.body}
                      </div>
                    );
                  }
                  const isAgent = m.sender_role === "AGENT";
                  return (
                    <div
                      key={m.id}
                      style={{
                        alignSelf: isAgent ? "flex-end" : "flex-start",
                        maxWidth: "78%",
                        padding: "11px 14px",
                        borderRadius: 16,
                        background: isAgent ? "#ffffff" : "rgba(255, 255, 255, 0.08)",
                        color: isAgent ? "#090a0d" : "#ffffff",
                        border: isAgent ? "1px solid #ffffff" : "1px solid rgba(228, 231, 238, 0.18)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 11, opacity: 0.72, marginBottom: 4 }}>
                        <strong>{m.sender_name}</strong>
                        <span>{fmtShortTime(m.created_at)}</span>
                      </div>
                      <div style={{ fontSize: 13.5, lineHeight: 1.48, whiteSpace: "pre-wrap" }}>
                        {m.body}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Admin Reply Composer */}
              <form
                onSubmit={handleSendReply}
                style={{
                  display: "flex",
                  gap: 10,
                  padding: "12px 16px",
                  borderTop: "1px solid rgba(228, 231, 238, 0.14)",
                  background: "rgba(0, 0, 0, 0.25)",
                }}
              >
                <input
                  className="adm-input"
                  style={{ flex: 1 }}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder={`Reply as ${activeConv.assigned_agent_name || "81LB Support"}…`}
                  disabled={sending}
                />
                <button type="submit" className="adm-btn-dark" disabled={sending || !reply.trim()}>
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
