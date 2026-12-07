"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  getOnlineSupportAgents,
  pickRandomOnlineAgent,
  type SupportAgent,
} from "@/lib/support-agents";
import type { Lang } from "@/lib/i18n";

interface SupportConversationRow {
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

interface SupportMessageRow {
  id: string;
  conversation_id: string;
  sender_role: "USER" | "AGENT" | "SYSTEM";
  sender_name: string;
  sender_avatar: string | null;
  body: string;
  created_at: string;
}

interface SupportConciergeChatProps {
  userId: string;
  username: string;
  lang: Lang;
  t: (en: string, az: string, ru?: string) => string;
}

function fmtChatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function SupportConciergeChat({
  userId,
  username,
  lang,
  t,
}: SupportConciergeChatProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [onlineAgents, setOnlineAgents] = useState<SupportAgent[]>(() =>
    getOnlineSupportAgents(new Date())
  );
  const [conv, setConv] = useState<SupportConversationRow | null>(null);
  const [messages, setMessages] = useState<SupportMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [connectingAgent, setConnectingAgent] = useState(false);
  const [agentTyping, setAgentTyping] = useState<SupportAgent | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Refresh online roster every 60s
  useEffect(() => {
    const id = setInterval(() => {
      setOnlineAgents(getOnlineSupportAgents(new Date()));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  const loadConversation = useCallback(async () => {
    const { data: convData } = await supabase
      .from("support_conversations")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (!convData) {
      setConv(null);
      setMessages([]);
      setLoading(false);
      return;
    }

    setConv(convData as SupportConversationRow);

    const { data: msgData } = await supabase
      .from("support_messages")
      .select("*")
      .eq("conversation_id", convData.id)
      .order("created_at", { ascending: true });

    setMessages((msgData ?? []) as SupportMessageRow[]);
    setLoading(false);

    if (convData.unread_user > 0) {
      await supabase
        .from("support_conversations")
        .update({ unread_user: 0 })
        .eq("id", convData.id);
    }
  }, [supabase, userId]);

  useEffect(() => {
    loadConversation();
    const poll = setInterval(() => {
      if (!document.hidden) loadConversation();
    }, 4000);
    return () => clearInterval(poll);
  }, [loadConversation]);

  // Auto-scroll to latest message
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, connectingAgent, agentTyping]);

  const quickChips = useMemo(
    () => [
      t("How do BTC deposits work?", "BTC depozit necə işləyir?", "Как работает депозит BTC?"),
      t("Explain the internal spread", "Daxili spred necə hesablanır?", "Как работает внутренний спред?"),
      t("Two-sided referral +1% boost", "İkitərəfli referal +1% bonusu", "Реферальный бонус +1% для обоих"),
      t("Check my withdrawal status", "Çıxarış sorğumun statusu", "Статус моей заявки на вывод"),
    ],
    [t]
  );

  async function handleSend(textOverride?: string) {
    const body = (textOverride ?? draft).trim();
    if (!body || sending) return;
    setSending(true);
    if (!textOverride) setDraft("");

    try {
      let activeConv = conv;
      let needsAgentAssignment = false;

      if (!activeConv) {
        // Create conversation + initial concierge welcome message so Admin sees full context
        const { data: created, error: createErr } = await supabase
          .from("support_conversations")
          .insert({
            user_id: userId,
            status: "OPEN",
            unread_admin: 1,
            unread_user: 0,
            last_message_preview: body.slice(0, 120),
            last_message_at: new Date().toISOString(),
          })
          .select("*")
          .single();

        if (createErr || !created) return;
        activeConv = created as SupportConversationRow;
        setConv(activeConv);
        needsAgentAssignment = true;
      } else {
        needsAgentAssignment = !activeConv.assigned_agent_id;
        await supabase
          .from("support_conversations")
          .update({
            status: "OPEN",
            unread_admin: (activeConv.unread_admin || 0) + 1,
            last_message_preview: body.slice(0, 120),
            last_message_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", activeConv.id);
      }

      // Insert user's message
      const { data: insertedUserMsg } = await supabase
        .from("support_messages")
        .insert({
          conversation_id: activeConv.id,
          sender_role: "USER",
          sender_name: `@${username}`,
          body,
        })
        .select("*")
        .single();

      if (insertedUserMsg) {
        setMessages((prev) => [...prev, insertedUserMsg as SupportMessageRow]);
      }

      // If no specialist assigned yet: wait realistically (~2.4s), pick random online specialist, join & greet!
      if (needsAgentAssignment && activeConv) {
        setConnectingAgent(true);
        const convId = activeConv.id;
        await new Promise((r) => setTimeout(r, 2400));

        const chosen = pickRandomOnlineAgent(new Date());
        await supabase
          .from("support_conversations")
          .update({
            assigned_agent_id: chosen.id,
            assigned_agent_name: chosen.name,
            assigned_agent_role: chosen.role,
            assigned_agent_avatar: chosen.avatar,
            updated_at: new Date().toISOString(),
          })
          .eq("id", convId);

        setConv((prev) =>
          prev
            ? {
                ...prev,
                assigned_agent_id: chosen.id,
                assigned_agent_name: chosen.name,
                assigned_agent_role: chosen.role,
                assigned_agent_avatar: chosen.avatar,
              }
            : prev
        );

        const joinedBody =
          lang === "az"
            ? `${chosen.name} (${chosen.role}) söhbətə qoşuldu.`
            : lang === "ru"
              ? `${chosen.name} (${chosen.role}) подключился(ась) к чату.`
              : `${chosen.name} (${chosen.role}) joined the conversation.`;

        const { data: sysMsg } = await supabase
          .from("support_messages")
          .insert({
            conversation_id: convId,
            sender_role: "SYSTEM",
            sender_name: "81LB Concierge",
            body: joinedBody,
          })
          .select("*")
          .single();

        if (sysMsg) {
          setMessages((prev) => [...prev, sysMsg as SupportMessageRow]);
        }

        setConnectingAgent(false);
        setAgentTyping(chosen);
        await new Promise((r) => setTimeout(r, 1400));

        const firstName = chosen.name.split(" ")[0];
        const greetingBody =
          lang === "az"
            ? `Salam @${username}! Mən ${firstName}, 81LB dəstək mütəxəssisiyəm. Mesajınızı aldım — indi hesabınızla bağlı detalları yoxlayıb sizə kömək edəcəyəm.`
            : lang === "ru"
              ? `Здравствуйте, @${username}! Меня зовут ${firstName}, специалист поддержки 81LB. Я получил(а) ваше сообщение и уже проверяю детали, скоро отвечу.`
              : `Hello @${username}! I'm ${firstName} from the 81LB Vault Desk. I've received your message and am reviewing the details now — I'll assist you right away.`;

        const { data: agentMsg } = await supabase
          .from("support_messages")
          .insert({
            conversation_id: convId,
            sender_role: "AGENT",
            sender_name: chosen.name,
            sender_avatar: chosen.avatar,
            body: greetingBody,
          })
          .select("*")
          .single();

        setAgentTyping(null);
        if (agentMsg) {
          setMessages((prev) => [...prev, agentMsg as SupportMessageRow]);
        }
      }
    } finally {
      setSending(false);
    }
  }

  const stackPreview = onlineAgents.slice(0, 6);
  const extraCount = Math.max(0, onlineAgents.length - stackPreview.length);

  return (
    <div className="sk-support-shell">
      {/* Top 24/7 Live Team Presence Header */}
      <div className="sk-support-header">
        <div className="sk-support-head-left">
          <div className="sk-support-live-pill">
            <span className="sk-live-dot" style={{ marginRight: 0 }} aria-hidden="true" />
            <span>
              {t(
                `${onlineAgents.length} specialists online · 24/7`,
                `${onlineAgents.length} mütəxəssis onlayn · 7/24`,
                `${onlineAgents.length} специалистов онлайн · 24/7`
              )}
            </span>
          </div>
          <h2>{t("81LB Private Concierge", "81LB 7/24 Dəstək Xətti", "Поддержка 81LB 24/7")}</h2>
          <p className="sk-sub" style={{ margin: "2px 0 0", fontSize: 13 }}>
            {conv?.assigned_agent_name
              ? t(
                  `Connected with ${conv.assigned_agent_name} · ${conv.assigned_agent_role || "Vault Specialist"}`,
                  `Bağlantı: ${conv.assigned_agent_name} · ${conv.assigned_agent_role || "Dəstək Mütəxəssisi"}`,
                  `На связи: ${conv.assigned_agent_name} · ${conv.assigned_agent_role || "Специалист"}`
                )
              : t(
                  "Average response under 1 minute · 37 global vault specialists",
                  "Orta cavab müddəti 1 dəqiqədən az · 37 əməkdaşlıq dəstək komandası",
                  "Среднее время ответа менее 1 минуты · 37 специалистов"
                )}
          </p>
        </div>

        {/* Online Specialists Avatar Stack */}
        <div className="sk-support-avatars" title={`${onlineAgents.length} online`}>
          {stackPreview.map((ag) => (
            <img
              key={ag.id}
              src={ag.avatar}
              alt={ag.name}
              title={`${ag.name} — ${ag.role}`}
              className="sk-support-avatar"
            />
          ))}
          {extraCount > 0 && <span className="sk-support-avatar-more">+{extraCount}</span>}
        </div>
      </div>

      {/* Chat Messages Feed */}
      <div className="sk-support-feed">
        {/* Auto-greeting bubble always shown at top of conversation */}
        <div className="sk-chat-row sk-chat-row-agent">
          <div className="sk-chat-bot-badge" aria-hidden="true">
            81LB
          </div>
          <div className="sk-chat-bubble sk-chat-bubble-agent">
            <div className="sk-chat-meta">
              <strong>{t("81LB Concierge", "81LB Dəstək", "Консьерж 81LB")}</strong>
              <span>24/7</span>
            </div>
            <p>
              {t(
                `Welcome, @${username}. How can our vault team help you today? Send a message below or tap a quick topic — an online specialist will join immediately.`,
                `Xoş gəldiniz, @${username}. 81LB dəstək komandası sizə bu gün necə kömək edə bilər? Aşağıda mesaj yazın və ya hazır mövzu seçin — onlayn mütəxəssis dərhal qoşulacaq.`,
                `Добро пожаловать, @${username}. Чем команда 81LB может вам помочь сегодня? Напишите сообщение или выберите тему — онлайн-специалист сразу подключится.`
              )}
            </p>
            {messages.length === 0 && !loading && (
              <div className="sk-chat-chips">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="sk-chat-chip"
                    onClick={() => handleSend(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Persisted Thread Messages */}
        {messages.map((m) => {
          if (m.sender_role === "SYSTEM") {
            return (
              <div key={m.id} className="sk-chat-system">
                <span>{m.body}</span>
              </div>
            );
          }

          const isUser = m.sender_role === "USER";
          return (
            <div
              key={m.id}
              className={isUser ? "sk-chat-row sk-chat-row-user" : "sk-chat-row sk-chat-row-agent"}
            >
              {!isUser &&
                (m.sender_avatar ? (
                  <img
                    src={m.sender_avatar}
                    alt={m.sender_name}
                    className="sk-chat-msg-avatar"
                  />
                ) : (
                  <div className="sk-chat-bot-badge">81LB</div>
                ))}
              <div
                className={
                  isUser
                    ? "sk-chat-bubble sk-chat-bubble-user"
                    : "sk-chat-bubble sk-chat-bubble-agent"
                }
              >
                <div className="sk-chat-meta">
                  <strong>{isUser ? t("You", "Siz", "Вы") : m.sender_name}</strong>
                  <span>{fmtChatTime(m.created_at)}</span>
                </div>
                <p>{m.body}</p>
              </div>
            </div>
          );
        })}

        {/* Connecting indicator while assigning a random online specialist */}
        {connectingAgent && (
          <div className="sk-chat-system sk-chat-connecting">
            <span className="sk-live-dot" style={{ marginRight: 6 }} aria-hidden="true" />
            <span>
              {t(
                "Connecting you with an available specialist…",
                "Uyğun onlayn mütəxəssisə yönləndirilirsiniz…",
                "Подключаем свободного специалиста…"
              )}
            </span>
          </div>
        )}

        {/* Typing indicator */}
        {agentTyping && (
          <div className="sk-chat-row sk-chat-row-agent">
            <img
              src={agentTyping.avatar}
              alt={agentTyping.name}
              className="sk-chat-msg-avatar"
            />
            <div className="sk-chat-bubble sk-chat-bubble-agent sk-chat-typing">
              <div className="sk-chat-meta">
                <strong>{agentTyping.name}</strong>
              </div>
              <div className="sk-typing-dots" aria-label="Typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Message Composer */}
      <form
        className="sk-support-composer"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t(
            "Write a message to 81LB support…",
            "81LB dəstək komandasına mesaj yazın…",
            "Напишите сообщение в поддержку 81LB…"
          )}
          disabled={sending}
        />
        <button type="submit" className="sk-primary" disabled={sending || !draft.trim()}>
          {t("Send", "Göndər", "Отправить")}
        </button>
      </form>
    </div>
  );
}
