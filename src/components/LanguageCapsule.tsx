"use client";

import React, { useEffect, useRef, useState } from "react";
import { LANG_DISPLAY_ORDER, LANG_META, type Lang } from "@/lib/i18n";

interface LanguageCapsuleProps {
  lang: Lang;
  onSelect: (next: Lang) => void;
  direction?: "down" | "up";
}

export default function LanguageCapsule({
  lang,
  onSelect,
  direction = "down",
}: LanguageCapsuleProps) {
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const clearTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleEnter = () => {
    clearTimer();
    setOpen(true);
  };

  const handleLeave = () => {
    clearTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  useEffect(() => () => clearTimer(), []);

  const current = LANG_META[lang] ?? LANG_META.en;

  return (
    <div
      ref={wrapRef}
      className={`sk-lang-drop${open ? " sk-lang-drop-open" : ""}${
        direction === "up" ? " sk-lang-drop-up" : ""
      }`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <button
        type="button"
        className="sk-lang-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        onClick={() => setOpen((v) => !v)}
      >
        <svg className="sk-lang-ico" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 6h9M8.5 4v2m3 0c-.8 3.6-2.9 6.6-6.5 8.5M6.5 9.5c1.3 1.9 3 3.4 5 4.5M14 19l3.2-8 3.3 8m-5.6-2.4h4.7"
          />
        </svg>
        <span>{current.short}</span>
      </button>

      <div className="sk-lang-menu" role="listbox" aria-label="Languages">
        {LANG_DISPLAY_ORDER.map((code) => {
          const item = LANG_META[code];
          const active = code === lang;
          return (
            <button
              key={code}
              type="button"
              role="option"
              aria-selected={active}
              className={`sk-lang-opt${active ? " sk-lang-opt-active" : ""}`}
              onClick={() => {
                onSelect(code);
                setOpen(false);
              }}
            >
              {item.nativeName}
            </button>
          );
        })}
      </div>
    </div>
  );
}
