import { useCallback, useEffect, useMemo, useState } from 'react';

// A signed-in user's notifications from the notifications table: loaded
// once, kept live over Supabase Realtime (a new one also shows a toast), and
// refreshed whenever the tab comes back into view in case the socket dropped
// while it was in the background. Shared by the customer app
// (context/NotificationsContext) and the agent portal
// (agent/context/AgentNotificationsContext); each passes its own client.
export function useNotificationsFeed(client, userId, notify) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await client
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    setItems(data || []);
    setLoading(false);
  }, [client, userId]);

  useEffect(() => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    load();

    const channel = client
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new;
          setItems((prev) => (prev.some((p) => p.id === n.id) ? prev : [n, ...prev]));
          const body = n.body && n.body.length > 90 ? `${n.body.slice(0, 90)}…` : n.body;
          notify(body ? `${n.title} — ${body}` : n.title, 'info', 6000);
        },
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      client.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [client, userId, load, notify]);

  const markRead = useCallback(
    (id) => {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      client
        .from('notifications')
        .update({ read: true })
        .eq('id', id)
        .then(() => {});
    },
    [client],
  );

  const markAllRead = useCallback(() => {
    const unreadIds = items.filter((n) => !n.read).map((n) => n.id);
    if (!unreadIds.length) return;
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    client
      .from('notifications')
      .update({ read: true })
      .in('id', unreadIds)
      .then(() => {});
  }, [client, items]);

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);

  return useMemo(
    () => ({ notifications: items, loading, unreadCount, markRead, markAllRead }),
    [items, loading, unreadCount, markRead, markAllRead],
  );
}

// "Recent" is the last 7 days, worked out from the date so notifications
// age into "Earlier" on their own.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export function splitRecent(list) {
  const cutoff = Date.now() - WEEK_MS;
  return {
    recent: list.filter((n) => new Date(n.created_at).getTime() >= cutoff),
    older: list.filter((n) => new Date(n.created_at).getTime() < cutoff),
  };
}

export function timeAgo(iso) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
