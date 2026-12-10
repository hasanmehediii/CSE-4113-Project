"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiBase, mutate } from "@/lib/api-client";
import { message } from "@/lib/civic";

export interface NotificationItem {
  id: string;
  account_id: string;
  complaint_id: string;
  type: "submitted" | "assigned" | "in_progress" | "completed" | "resolved" | "rejected" | "reopened";
  title: string;
  title_en: string;
  title_bn: string;
  text_en: string;
  text_bn: string;
  read: boolean;
  read_at: number | null;
  created_at: number;
}

export interface NotificationFeed {
  unread_count: number;
  total: number;
  items: NotificationItem[];
}

export type DeliveryMode = "live" | "polling" | "idle";

export function useNotifications(
  enabled: boolean,
  options: { limit?: number; offset?: number; unreadOnly?: boolean; pollMs?: number } = {},
) {
  const { limit = 20, offset = 0, unreadOnly = false, pollMs = 20000 } = options;
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<DeliveryMode>(enabled ? "polling" : "idle");
  const alive = useRef(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!enabled) return;
    try {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
        unread_only: String(unreadOnly),
      });
      const data = await api<NotificationFeed>(`/me/notifications?${params.toString()}`, { signal });
      if (!alive.current || signal?.aborted) return;
      setItems(data.items);
      setUnreadCount(data.unread_count);
      setTotal(data.total);
      setError("");
      setLoading(false);
    } catch (cause) {
      if (!alive.current || signal?.aborted) return;
      setError(message(cause));
      setLoading(false);
    }
  }, [enabled, limit, offset, unreadOnly]);

  useEffect(() => {
    alive.current = true;
    if (!enabled) {
      return () => { alive.current = false; };
    }
    const controller = new AbortController();
    const initialTimer = setTimeout(() => { void load(controller.signal); }, 0);

    let source: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | undefined;

    const startPolling = () => {
      if (!alive.current) return;
      setMode("polling");
      if (!pollTimer) {
        pollTimer = setInterval(() => {
          void load(controller.signal);
        }, pollMs);
      }
    };

    if (typeof EventSource !== "undefined") {
      try {
        source = new EventSource(`${apiBase}/me/notifications/stream`, { withCredentials: true });
        source.addEventListener("snapshot", event => {
          if (!alive.current) return;
          setMode("live");
          if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = undefined;
          }
          try {
            const payload = JSON.parse((event as MessageEvent).data) as { unread_count?: number };
            if (typeof payload.unread_count === "number") {
              setUnreadCount(payload.unread_count);
            }
          } catch {
            // Ignore malformed event data.
          }
        });
        source.addEventListener("notification", event => {
          if (!alive.current) return;
          try {
            const incoming = JSON.parse((event as MessageEvent).data) as NotificationItem;
            setUnreadCount(count => count + (incoming.read ? 0 : 1));
            setTotal(count => count + 1);
            if (offset === 0 && (!unreadOnly || !incoming.read)) {
              setItems(previous => {
                if (previous.some(item => item.id === incoming.id)) return previous;
                return [incoming, ...previous].slice(0, limit);
              });
            }
          } catch {
            void load(controller.signal);
          }
        });
        source.onerror = () => {
          source?.close();
          source = null;
          startPolling();
        };
      } catch {
        startPolling();
      }
    } else {
      startPolling();
    }

    const onFocus = () => { void load(controller.signal); };
    window.addEventListener("focus", onFocus);

    return () => {
      alive.current = false;
      clearTimeout(initialTimer);
      controller.abort();
      source?.close();
      if (pollTimer) clearInterval(pollTimer);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, load, limit, offset, unreadOnly, pollMs]);

  const markRead = useCallback(async (id: string) => {
    setBusy(true);
    setError("");
    try {
      const result = await mutate<{ notification: NotificationItem; unread_count: number }>(
        `/me/notifications/${encodeURIComponent(id)}/read`,
        undefined,
        "PATCH",
      );
      if (!alive.current) return;
      setUnreadCount(result.unread_count);
      setItems(previous =>
        unreadOnly
          ? previous.filter(item => item.id !== id)
          : previous.map(item => (item.id === id ? result.notification : item)),
      );
      if (unreadOnly) setTotal(count => Math.max(0, count - 1));
    } catch (cause) {
      if (alive.current) setError(message(cause));
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [unreadOnly]);

  const markAllRead = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      await mutate<{ updated: number; unread_count: number }>("/me/notifications/read-all", undefined, "POST");
      if (!alive.current) return;
      setUnreadCount(0);
      setItems(previous =>
        unreadOnly
          ? []
          : previous.map(item => (item.read ? item : { ...item, read: true, read_at: Math.floor(Date.now() / 1000) })),
      );
      if (unreadOnly) setTotal(0);
    } catch (cause) {
      if (alive.current) setError(message(cause));
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [unreadOnly]);

  return {
    items: enabled ? items : [],
    unreadCount: enabled ? unreadCount : 0,
    total: enabled ? total : 0,
    loading: enabled ? loading : false,
    error: enabled ? error : "",
    busy,
    mode: enabled ? mode : "idle",
    reload: () => load(),
    markRead,
    markAllRead,
  };
}
