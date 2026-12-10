"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "./Providers";
import { useNotifications } from "@/hooks/useNotifications";
import { date } from "@/lib/civic";

export default function NotificationBell() {
  const { user, language, t } = useApp();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const { items, unreadCount, loading, error, busy, mode, reload, markRead, markAllRead } = useNotifications(
    Boolean(user),
    { limit: 6 },
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!user) return null;

  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={wrapper} className="notif-bell-wrap">
      <button
        type="button"
        className="notif-bell-btn"
        aria-expanded={open}
        aria-controls="notif-popover"
        aria-label={t(
          `Notifications (${unreadCount} unread)`,
          `বিজ্ঞপ্তি (${unreadCount}টি অপঠিত)`,
        )}
        onClick={() => setOpen(prev => !prev)}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && <span className="notif-badge" aria-hidden="true">{badgeText}</span>}
      </button>

      {open && (
        <div id="notif-popover" className="notif-popover" role="region" aria-label={t("Notifications", "বিজ্ঞপ্তি")}>
          <div className="notif-popover-head">
            <div>
              <strong>{t("Notifications", "বিজ্ঞপ্তি")}</strong>
              <small className="notif-mode-pill">
                {mode === "live" ? t("Live", "লাইভ") : t("Auto-refresh", "অটো-রিফ্রেশ")}
              </small>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() => void markAllRead()}
              >
                {t("Mark all read", "সব পঠিত করুন")}
              </button>
            )}
          </div>

          {error && (
            <p className="notif-popover-msg">
              {error}{" "}
              <button type="button" className="text-link" onClick={() => void reload()}>
                {t("Retry", "আবার চেষ্টা")}
              </button>
            </p>
          )}
          {loading && !items.length && (
            <p className="notif-popover-msg">{t("Loading notifications…", "বিজ্ঞপ্তি লোড হচ্ছে…")}</p>
          )}
          {!loading && !error && !items.length && (
            <p className="notif-popover-msg">{t("No notifications yet.", "এখনো কোনো বিজ্ঞপ্তি নেই।")}</p>
          )}

          {!!items.length && (
            <ul className="notif-popover-list">
              {items.map(item => (
                <li key={item.id} className={item.read ? "notif-item" : "notif-item unread"}>
                  <Link
                    href={`/complaints/${item.complaint_id}`}
                    onClick={() => {
                      if (!item.read) void markRead(item.id);
                      setOpen(false);
                    }}
                  >
                    <strong>{language === "bn" ? item.title_bn : item.title_en}</strong>
                    <p>{language === "bn" ? item.text_bn : item.text_en}</p>
                    <small>{date(item.created_at)}</small>
                  </Link>
                  {!item.read && (
                    <button
                      type="button"
                      className="notif-mark-btn"
                      disabled={busy}
                      aria-label={t("Mark as read", "পঠিত হিসেবে চিহ্নিত করুন")}
                      onClick={() => void markRead(item.id)}
                    >
                      ✓
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="notif-popover-foot">
            <Link href="/notifications" onClick={() => setOpen(false)}>
              {t("View all notifications", "সব বিজ্ঞপ্তি দেখুন")} →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
