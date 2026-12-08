"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCivicLocale } from "@/hooks/useCivicLocale";
import { mutate } from "@/lib/api-client";
import { message, useResource } from "@/lib/civic";
import { notificationMessageKey, type NotificationItem, type NotificationPage } from "@/lib/notifications";
import { CivicShell, Feedback, Gate } from "./CivicUI";
import { useApp } from "./Providers";

const PAGE_SIZE = 20;

export default function NotificationsInbox() {
  return <Gate><InboxGate /></Gate>;
}

function InboxGate() {
  const { user } = useApp();
  if (!user) return null;
  return <InboxContent key={user.id} />;
}

function InboxContent() {
  const { tr, date, number } = useCivicLocale();
  const { setUnreadNotifications } = useApp();
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [readError, setReadError] = useState("");
  const [failedReadId, setFailedReadId] = useState<string | null>(null);

  const inbox = useResource<NotificationPage>(`/notifications?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`);
  const items = Array.isArray(inbox.data?.items) ? inbox.data.items : [];
  const unreadCount = typeof inbox.data?.unread_count === "number" ? inbox.data.unread_count : 0;
  const total = typeof inbox.data?.total === "number" ? inbox.data.total : items.length;

  useEffect(() => {
    if (inbox.data && typeof inbox.data.unread_count === "number") {
      setUnreadNotifications(inbox.data.unread_count);
    }
  }, [inbox.data, setUnreadNotifications]);

  async function markRead(id: string) {
    setBusyId(id);
    setReadError("");
    setFailedReadId(null);
    try {
      await mutate<NotificationItem>(`/notifications/${encodeURIComponent(id)}/read`, undefined, "PATCH");
      await inbox.reload();
    } catch (error) {
      setReadError(message(error) || "Could not mark notification as read.");
      setFailedReadId(id);
    } finally {
      setBusyId(null);
    }
  }

  const hasNext = typeof inbox.data?.total === "number"
    ? (page + 1) * PAGE_SIZE < inbox.data.total
    : items.length >= PAGE_SIZE;

  return <CivicShell
    title={tr("Notifications")}
    intro={tr("Updates on work assignments and completed reports.")}
  >
    <div className="civic-stats">
      <div>
        <strong>{inbox.data ? number(unreadCount) : "—"}</strong>
        <span>{tr("Unread notifications")}</span>
      </div>
      <div>
        <strong>{inbox.data ? number(total) : "—"}</strong>
        <span>{tr("Total notifications")}</span>
      </div>
    </div>

    {readError && <p role="alert" className="alert error">
      {tr(readError)}{" "}
      {failedReadId && <button type="button" disabled={busyId === failedReadId} onClick={() => void markRead(failedReadId)}>
        {tr("Retry")}
      </button>}
    </p>}

    <Feedback
      loading={inbox.loading}
      error={inbox.error}
      empty={!items.length}
      emptyMessage="No notifications yet."
      retry={() => void inbox.reload()}
    />

    <div className="notifications-list">
      {items.map(item => {
        const unread = item.read_at === null;
        return <article key={item.id} className={`civic-card notification-card${unread ? " unread" : ""}`}>
          <div className="civic-card-meta">
            <span className={`civic-badge ${unread ? "assigned" : "unknown"}`}>
              {tr(unread ? "Unread" : "Read")}
            </span>
            <time dateTime={new Date(item.created_at * 1000).toISOString()}>{date(item.created_at)}</time>
          </div>
          <p className="notification-message">{tr(notificationMessageKey(item.event_kind))}</p>
          <div className="notification-actions">
            <Link className="button secondary" href={`/complaints/${encodeURIComponent(item.complaint_id)}`}>
              {tr("View report")}
            </Link>
            {unread && <button
              type="button"
              className="button"
              disabled={busyId === item.id}
              onClick={() => void markRead(item.id)}
            >
              {tr(busyId === item.id ? "Marking…" : "Mark as read")}
            </button>}
          </div>
        </article>;
      })}
    </div>

    <div className="civic-toolbar">
      <button
        type="button"
        className="button secondary"
        disabled={!page || inbox.loading}
        onClick={() => setPage(current => Math.max(0, current - 1))}
      >
        {tr("Previous")}
      </button>
      <span>{tr("Page ")}{number(page + 1)}</span>
      <button
        type="button"
        className="button secondary"
        disabled={!hasNext || inbox.loading}
        onClick={() => setPage(current => current + 1)}
      >
        {tr("Next")}
      </button>
    </div>
  </CivicShell>;
}

