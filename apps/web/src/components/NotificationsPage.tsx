"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "./Providers";
import { CivicShell, Feedback, Gate } from "./CivicUI";
import { useNotifications } from "@/hooks/useNotifications";
import { date } from "@/lib/civic";

export default function NotificationsPage() {
  return (
    <Gate>
      <NotificationsView />
    </Gate>
  );
}

function NotificationsView() {
  const { language, t } = useApp();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(0);
  const pageSize = 20;
  const { items, unreadCount, total, loading, error, busy, mode, reload, markRead, markAllRead } = useNotifications(
    true,
    { limit: pageSize, offset: page * pageSize, unreadOnly: filter === "unread" },
  );

  return (
    <CivicShell
      title={t("Complaint notifications", "অভিযোগের বিজ্ঞপ্তি")}
      intro={t(
        "Follow every update on your complaints — from submission and worker assignment to completion, resolution, or review.",
        "জমা দেওয়া ও কর্মী নিয়োগ থেকে শুরু করে কাজ সম্পন্ন, সমাধান বা পর্যালোচনা পর্যন্ত আপনার অভিযোগের প্রতিটি আপডেট দেখুন।",
      )}
    >
      <div className="civic-toolbar notif-toolbar">
        <div className="civic-tabs" role="group" aria-label={t("Filter notifications", "বিজ্ঞপ্তি ফিল্টার")}>
          <button
            type="button"
            aria-pressed={filter === "all"}
            onClick={() => { setFilter("all"); setPage(0); }}
          >
            {t("All", "সব")}
          </button>
          <button
            type="button"
            aria-pressed={filter === "unread"}
            onClick={() => { setFilter("unread"); setPage(0); }}
          >
            {t(`Unread (${unreadCount})`, `অপঠিত (${unreadCount})`)}
          </button>
        </div>
        <div className="notif-toolbar-actions">
          <span className="notif-mode-pill" role="status">
            {mode === "live"
              ? t("Live updates connected", "লাইভ আপডেট সংযুক্ত")
              : t("Auto-refresh fallback active", "অটো-রিফ্রেশ চালু আছে")}
          </span>
          <button
            type="button"
            className="button secondary"
            disabled={busy || unreadCount === 0}
            onClick={() => void markAllRead()}
          >
            {t("Mark all as read", "সব পঠিত হিসেবে চিহ্নিত করুন")}
          </button>
        </div>
      </div>

      <Feedback
        loading={loading && !items.length}
        error={error}
        empty={!loading && !error && !items.length}
        emptyMessage={filter === "unread" ? "You have no unread notifications." : "You have no notifications yet."}
        retry={() => void reload()}
      />

      {!!items.length && (
        <div className="notif-list">
          {items.map(item => (
            <article key={item.id} className={item.read ? "civic-card notif-card" : "civic-card notif-card unread"}>
              <div className="notif-card-head">
                <span className={`notif-type-tag notif-type-${item.type}`}>
                  {language === "bn" ? item.title_bn : item.title_en}
                </span>
                <small>{date(item.created_at)}</small>
              </div>
              <p>{language === "bn" ? item.text_bn : item.text_en}</p>
              <div className="notif-card-actions">
                <Link className="text-link" href={`/complaints/${item.complaint_id}`}>
                  {t("Open complaint", "অভিযোগ দেখুন")} →
                </Link>
                {!item.read ? (
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={busy}
                    onClick={() => void markRead(item.id)}
                  >
                    {t("Mark as read", "পঠিত করুন")}
                  </button>
                ) : (
                  <span className="notif-read-label">{t("Read", "পঠিত")}</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="civic-toolbar">
        <button
          type="button"
          className="button secondary"
          disabled={!page || loading}
          onClick={() => setPage(p => Math.max(0, p - 1))}
        >
          {t("Previous", "আগের পাতা")}
        </button>
        <span>
          {t("Page", "পাতা")} {page + 1} · {total} {t("total", "মোট")}
        </span>
        <button
          type="button"
          className="button secondary"
          disabled={loading || (page + 1) * pageSize >= total}
          onClick={() => setPage(p => p + 1)}
        >
          {t("Next", "পরের পাতা")}
        </button>
      </div>
    </CivicShell>
  );
}
