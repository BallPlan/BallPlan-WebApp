import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, BellOff, CheckCheck, ImageOff, PencilLine, Globe, EyeOff, Trash2, Star, Flag } from 'lucide-react';
import { useAgentNotifications } from '../context/AgentNotificationsContext';
import { splitRecent, timeAgo } from '../../utils/useNotificationsFeed';

// Kinds written by the agent triggers (migration 20261209000000).
export const AGENT_KIND = {
  lost_photos: { icon: ImageOff, tone: 'red' },
  venue_updated: { icon: PencilLine },
  venue_published: { icon: Globe, tone: 'green' },
  venue_unpublished: { icon: EyeOff },
  venue_deleted: { icon: Trash2, tone: 'red' },
  agent_review: { icon: Star },
  agent_price_report: { icon: Flag },
};

const TONE = {
  red: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  brand: 'bg-brand/10 text-brand',
};

export function NotificationIcon({ n, size = 16 }) {
  const { icon: Icon = Bell, tone = 'brand' } = AGENT_KIND[n.kind] || {};
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
        n.read ? 'bg-ink/5 text-ink/30 dark:bg-white/10 dark:text-white/30' : TONE[tone]
      }`}
    >
      <Icon size={size} />
    </span>
  );
}

// Opens a notification: marks it read and follows its in-app link.
export function useOpenNotification() {
  const navigate = useNavigate();
  const { markRead } = useAgentNotifications();
  return (n) => {
    if (!n.read) markRead(n.id);
    if (typeof n.link === 'string' && n.link.startsWith('/') && !n.link.startsWith('//')) navigate(n.link);
  };
}

function NotificationList({ title, list, onOpen }) {
  if (list.length === 0) return null;
  return (
    <div className="mb-8">
      <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-ink/40 dark:text-white/40">{title}</h2>
      <div className="space-y-2">
        {list.map((n, i) => (
          <motion.button
            key={n.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 8) * 0.04 }}
            onClick={() => onOpen(n)}
            className={`flex w-full items-start gap-3 rounded-2xl p-4 text-left shadow-card transition hover:shadow-card-hover ${
              n.read ? 'bg-white/70 dark:bg-white/5' : 'bg-white dark:bg-[#1a1b20]'
            }`}
          >
            <NotificationIcon n={n} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p
                  className={`truncate text-sm ${
                    n.read ? 'font-medium text-ink/60 dark:text-white/60' : 'font-bold text-ink dark:text-white'
                  }`}
                >
                  {n.title}
                </p>
                {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />}
              </div>
              <p className="mt-0.5 text-sm text-ink/55 dark:text-white/55">{n.body}</p>
              <p className="mt-1 text-xs text-ink/35 dark:text-white/35">{timeAgo(n.created_at)}</p>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

export default function AgentNotifications() {
  const { notifications, loading, unreadCount, markAllRead } = useAgentNotifications();
  const open = useOpenNotification();
  const { recent, older } = useMemo(() => splitRecent(notifications), [notifications]);

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center text-2xl font-extrabold text-ink dark:text-white">
            Notifications
            {unreadCount > 0 && (
              <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">
                {unreadCount} new
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-ink/50 dark:text-white/50">
            Updates about your venues: changes by the BallPlan team, reviews, price reports and photos to replace.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllRead}
            className="flex items-center gap-1.5 text-sm font-semibold text-brand transition hover:text-brand-dark"
          >
            <CheckCheck size={16} /> Mark all as read
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white shadow-card dark:bg-white/5" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-ink/15 bg-white/60 py-16 text-center dark:border-white/15 dark:bg-white/5">
          <BellOff size={40} className="text-ink/20 dark:text-white/20" />
          <p className="mt-3 text-ink/50 dark:text-white/50">You're all caught up.</p>
        </div>
      ) : (
        <>
          <NotificationList title="Recent" list={recent} onOpen={open} />
          <NotificationList title="Earlier" list={older} onOpen={open} />
        </>
      )}
    </div>
  );
}
