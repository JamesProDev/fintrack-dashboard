import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Get the logged in user's id from localStorage
export const getUserId = (): string => {
  return localStorage.getItem("fintrack_user_id") || "";
};

// Use this for all database queries — automatically filters by user_id
export const db = {
  savings: () =>
    supabase.from("savings_accounts").select("*").eq("user_id", getUserId()),

  savingsInsert: (data: object) =>
    supabase.from("savings_accounts").insert({ ...data, user_id: getUserId() }),

  savingsUpdate: (id: string, data: object) =>
    supabase.from("savings_accounts").update(data).eq("id", id).eq("user_id", getUserId()),

  savingsDelete: (id: string) =>
    supabase.from("savings_accounts").delete().eq("id", id).eq("user_id", getUserId()),

  balanceHistory: () =>
    supabase.from("balance_history").select("*, savings_accounts(account_name, bank_name)").eq("user_id", getUserId()).order("recorded_at", { ascending: false }),

  stocks: () =>
    supabase.from("stock_holdings").select("*").eq("user_id", getUserId()).eq("is_active", true),

  stocksInsert: (data: object) =>
    supabase.from("stock_holdings").insert({ ...data, user_id: getUserId() }),

  stocksUpdate: (id: string, data: object) =>
    supabase.from("stock_holdings").update(data).eq("id", id).eq("user_id", getUserId()),

  stocksDelete: (id: string) =>
    supabase.from("stock_holdings").update({ is_active: false }).eq("id", id).eq("user_id", getUserId()),

  snapshots: () =>
    supabase.from("earnings_snapshots").select("*").eq("user_id", getUserId()).order("snapshot_date", { ascending: true }),

  notifications: () =>
    supabase.from("notifications").select("*").eq("user_id", getUserId()).order("created_at", { ascending: false }),

  notificationMarkRead: (id: string) =>
    supabase.from("notifications").update({ is_read: true }).eq("id", id).eq("user_id", getUserId()),

  notificationMarkAllRead: () =>
    supabase.from("notifications").update({ is_read: true }).eq("user_id", getUserId()).eq("is_read", false),
};