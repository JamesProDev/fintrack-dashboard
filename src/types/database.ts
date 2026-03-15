export interface SavingsAccount {
  id: string;
  user_id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  interest_rate: number;
  currency?: string;
  notes?: string;
  created_at: string;
}

export interface BalanceHistory {
  id: string;
  account_id: string;
  previous_balance: number;
  new_balance: number;
  change_amount: number;
  reason: string;
  created_at: string;
  // joined fields
  account_name?: string;
  bank_name?: string;
  savings_accounts?: { account_name: string; bank_name: string };
}

export interface StockHolding {
  id: string;
  user_id: string;
  ticker: string;
  company_name: string;
  shares: number;
  avg_buy_price: number;
  currency: string;
  is_active?: boolean;
  current_price?: number;
  created_at?: string;
}

export interface EarningsSnapshot {
  id: string;
  user_id: string;
  snapshot_date: string;
  total_value: number;
  daily_change: number;
  monthly_change: number;
}

export interface Notification {
  id: string;
  user_id: string;
  type: "success" | "alert" | "warning" | "info";
  title: string;
  message: string;
  is_read: boolean;
  read?: boolean; // backwards compat
  created_at: string;
}
