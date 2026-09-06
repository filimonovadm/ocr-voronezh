import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { bookingsApi, newsApi } from "@/api/endpoints";
import { buildNotifications, MAX_NOTIFICATIONS, type AppNotification } from "@/lib/notifications";
import { useAuthStore } from "@/store/auth";
import { useCityStore } from "@/store/city";

export interface NotificationItem extends AppNotification {
  read: boolean;
}

const STORAGE_PREFIX = "hl:notifications:read:";
const STORED_IDS_LIMIT = MAX_NOTIFICATIONS * 4;

const listeners = new Set<() => void>();
let snapshotKey = "";
let snapshotIds: string[] = [];

function storageKey(userId?: string) {
  return `${STORAGE_PREFIX}${userId ?? "guest"}`;
}

function readStorage(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function getSnapshot(key: string): string[] {
  if (snapshotKey !== key) {
    snapshotKey = key;
    snapshotIds = readStorage(key);
  }
  return snapshotIds;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persist(key: string, ids: string[]) {
  snapshotKey = key;
  snapshotIds = ids.slice(-STORED_IDS_LIMIT);
  try {
    window.localStorage.setItem(key, JSON.stringify(snapshotIds));
  } catch {
    // приватный режим/переполнение — прочитанное просто не переживёт перезагрузку
  }
  for (const listener of listeners) listener();
}

/** Force the global cache to re-read from storage for the given key. */
function invalidateCache(key: string) {
  snapshotKey = key;
  snapshotIds = readStorage(key);
  for (const listener of listeners) listener();
}

export function useNotifications() {
  const { user, isAuthenticated } = useAuthStore();
  const { cityId } = useCityStore();

  const key = storageKey(user?.id);

  useEffect(() => {
    invalidateCache(key);
  }, [key]);

  const readIds = useSyncExternalStore(
    subscribe,
    useCallback(() => getSnapshot(key), [key]),
    useCallback(() => getSnapshot(key), [key]),
  );

  const bookingsQuery = useQuery({
    queryKey: ["notifications", "bookings"],
    queryFn: () => bookingsApi.my(),
    enabled: isAuthenticated,
  });

  const newsCityId = cityId === "all" ? undefined : cityId;
  const newsQuery = useQuery({
    queryKey: ["notifications", "news", newsCityId],
    queryFn: () => newsApi.list({ cityId: newsCityId }),
    enabled: isAuthenticated,
  });

  const notifications = useMemo<NotificationItem[]>(() => {
    const readSet = new Set(readIds);
    return buildNotifications(bookingsQuery.data ?? [], newsQuery.data ?? []).map((item) => ({
      ...item,
      read: readSet.has(item.id),
    }));
  }, [bookingsQuery.data, newsQuery.data, readIds]);

  const unreadCount = notifications.reduce((sum, item) => (item.read ? sum : sum + 1), 0);

  const markRead = useCallback(
    (id: string) => {
      if (getSnapshot(key).includes(id)) return;
      persist(key, [...getSnapshot(key), id]);
    },
    [key],
  );

  const markAllRead = useCallback(() => {
    const known = new Set(getSnapshot(key));
    const missing = notifications.filter((item) => !known.has(item.id)).map((item) => item.id);
    if (missing.length === 0) return;
    persist(key, [...getSnapshot(key), ...missing]);
  }, [key, notifications]);

  return {
    notifications,
    unreadCount,
    markRead,
    markAllRead,
    isLoading: bookingsQuery.isLoading || newsQuery.isLoading,
    isError: bookingsQuery.isError || newsQuery.isError,
    refetch: () => {
      void bookingsQuery.refetch();
      void newsQuery.refetch();
    },
  };
}
