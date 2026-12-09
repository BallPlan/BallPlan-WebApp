import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, ChevronDown, Settings, LogOut, Sun, Moon, Bell, CheckCheck } from 'lucide-react';
import { useAgentAuth } from '../context/AgentAuthContext';
import { useAgentNotifications } from '../context/AgentNotificationsContext';
import { NotificationIcon, useOpenNotification } from '../pages/AgentNotifications';
import { useAgentThemeStore, setAgentTheme } from '../../shared/store';
import { timeAgo } from '../../utils/useNotificationsFeed';

export default function AgentTopHeader({ onOpenMobileMenu }) {
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  // Menus close whenever the page changes (links, Back button).
  const { pathname } = useLocation();
  const [openedOn, setOpenedOn] = useState(pathname);
  if (openedOn !== pathname) {
    setOpenedOn(pathname);
    setNotifOpen(false);
    setProfileOpen(false);
  }
  const { user } = useAgentAuth();
  const theme = useAgentThemeStore();
  const { notifications, unreadCount, markAllRead } = useAgentNotifications();
  const openNotification = useOpenNotification();
  const latest = notifications.slice(0, 6);

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ''}`.trim()
    : user?.email?.split('@')[0] || 'Agent';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-ink/8 bg-white/90 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#15161a]/90 sm:px-6">
      <button
        onClick={onOpenMobileMenu}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink/60 hover:bg-ink/5 dark:text-white/60 dark:hover:bg-white/10 lg:hidden"
        aria-label="Open menu"
      >
        <Menu size={19} />
      </button>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <button
          onClick={() => setAgentTheme(theme === 'dark' ? 'light' : 'dark')}
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink/60 transition hover:bg-ink/5 dark:text-white/60 dark:hover:bg-white/10"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <div className="relative">
          <button
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-ink/60 transition hover:bg-ink/5 dark:text-white/60 dark:hover:bg-white/10"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          <AnimatePresence>
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-0" onClick={() => setNotifOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  className="absolute right-0 z-10 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white shadow-card-hover dark:bg-[#1e1f24]"
                >
                  <div className="flex items-center justify-between border-b border-ink/8 px-4 py-3 dark:border-white/10">
                    <p className="text-sm font-bold text-ink dark:text-white">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="flex items-center gap-1 text-xs font-semibold text-brand"
                      >
                        <CheckCheck size={13} /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {latest.length === 0 && (
                      <p className="p-6 text-center text-xs text-ink/40 dark:text-white/40">You're all caught up.</p>
                    )}
                    {latest.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          openNotification(n);
                          setNotifOpen(false);
                        }}
                        className="flex w-full items-start gap-3 border-b border-ink/5 px-4 py-3 text-left transition last:border-0 hover:bg-ink/[0.03] dark:border-white/5 dark:hover:bg-white/5"
                      >
                        <NotificationIcon n={n} size={15} />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs ${n.read ? 'font-medium text-ink/60 dark:text-white/60' : 'font-bold text-ink dark:text-white'}`}
                          >
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-ink/50 dark:text-white/50">{n.body}</p>
                          <p className="mt-0.5 text-[11px] text-ink/35 dark:text-white/35">{timeAgo(n.created_at)}</p>
                        </div>
                        {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      navigate('/notifications');
                      setNotifOpen(false);
                    }}
                    className="w-full border-t border-ink/8 py-2.5 text-xs font-bold text-brand transition hover:bg-brand/5 dark:border-white/10"
                  >
                    See all notifications
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        <div className="relative">
          <button
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-ink/5 dark:hover:bg-white/10"
          >
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                {initials}
              </span>
            )}
            <span className="hidden text-sm font-semibold text-ink dark:text-white sm:block">{displayName}</span>
            <ChevronDown size={14} className="hidden text-ink/40 dark:text-white/40 sm:block" />
          </button>
          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                className="absolute right-0 mt-2 w-48 overflow-hidden rounded-2xl bg-white p-1.5 shadow-card-hover dark:bg-[#1e1f24]"
              >
                <p className="truncate px-3 py-2 text-xs text-ink/40 dark:text-white/40">{user?.email}</p>
                <button
                  onClick={() => {
                    navigate('/settings');
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-ink/70 hover:bg-ink/5 dark:text-white/70 dark:hover:bg-white/10"
                >
                  <Settings size={15} /> Settings
                </button>
                <button
                  onClick={() => {
                    navigate('/logout');
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <LogOut size={15} /> Log out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
