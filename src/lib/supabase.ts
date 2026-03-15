import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Get the logged in user's id from localStorage
export const getUserId = (): string => {
  return localStorage.getItem("fintrack_user_id") || "";
};

// Get the workspace id from localStorage
export const getWorkspaceId = (): string => {
  return localStorage.getItem("fintrack_workspace_id") || "";
};

// Use this for all database queries — filters by workspace_id so both partners share data
export const db = {
  savings: () =>
    supabase.from("savings_accounts").select("*").eq("workspace_id", getWorkspaceId()),
  savingsInsert: (data: object) =>
    supabase.from("savings_accounts").insert({ ...data, user_id: getUserId(), workspace_id: getWorkspaceId() }),
  savingsUpdate: (id: string, data: object) =>
    supabase.from("savings_accounts").update(data).eq("id", id).eq("workspace_id", getWorkspaceId()),
  savingsDelete: (id: string) =>
    supabase.from("savings_accounts").delete().eq("id", id).eq("workspace_id", getWorkspaceId()),
  balanceHistory: () =>
    supabase.from("balance_history").select("*, savings_accounts(account_name, bank_name)").eq("workspace_id", getWorkspaceId()).order("recorded_at", { ascending: false }),
  stocks: () =>
    supabase.from("stock_holdings").select("*").eq("workspace_id", getWorkspaceId()).eq("is_active", true),
  stocksInsert: (data: object) =>
    supabase.from("stock_holdings").insert({ ...data, user_id: getUserId(), workspace_id: getWorkspaceId() }),
  stocksUpdate: (id: string, data: object) =>
    supabase.from("stock_holdings").update(data).eq("id", id).eq("workspace_id", getWorkspaceId()),
  stocksDelete: (id: string) =>
    supabase.from("stock_holdings").update({ is_active: false }).eq("id", id).eq("workspace_id", getWorkspaceId()),
  snapshots: () =>
    supabase.from("earnings_snapshots").select("*").eq("workspace_id", getWorkspaceId()).order("snapshot_date", { ascending: true }),
  notifications: () =>
    supabase.from("notifications").select("*").eq("workspace_id", getWorkspaceId()).order("created_at", { ascending: false }),
  notificationMarkRead: (id: string) =>
    supabase.from("notifications").update({ is_read: true }).eq("id", id),
  notificationMarkAllRead: () =>
    supabase.from("notifications").update({ is_read: true }).eq("workspace_id", getWorkspaceId()).eq("is_read", false),
};