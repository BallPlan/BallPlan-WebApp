import { createContext, useContext } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAgentAuth } from './AgentAuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotificationsFeed } from '../../utils/useNotificationsFeed';

const AgentNotificationsContext = createContext(null);

// The signed-in agent's notifications, live: only about their own venues
// (staff edits, publish/unpublish, reviews, price reports, lost photos).
// They're written by database triggers; see migration
// 20261209000000_agent_notifications.sql.
export function AgentNotificationsProvider({ children }) {
  const { user, isAgent } = useAgentAuth();
  const { notify } = useToast();
  const value = useNotificationsFeed(supabase, isAgent ? (user?.id ?? null) : null, notify);
  return <AgentNotificationsContext.Provider value={value}>{children}</AgentNotificationsContext.Provider>;
}

export function useAgentNotifications() {
  const ctx = useContext(AgentNotificationsContext);
  if (!ctx) throw new Error('useAgentNotifications must be used within AgentNotificationsProvider');
  return ctx;
}
