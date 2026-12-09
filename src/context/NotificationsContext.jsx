import { createContext, useContext } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useNotificationsFeed } from '../utils/useNotificationsFeed';

const NotificationsContext = createContext(null);

// The signed-in customer's notifications, live (see utils/useNotificationsFeed).
export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const { notify } = useToast();
  const value = useNotificationsFeed(supabase, user?.id ?? null, notify);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationsProvider');
  return ctx;
}
