export interface SavingsAccount {
  id: string;
  user_id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  interest_rate: number;
  currency?: string;
  notes?: string;
  is_active?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface BalanceHistory {
  id: string;
  account_id: string;
  user_id: string;
  old_balance: number;
  new_balance: number;
  change_reason?: string;
  recorded_at: string;
  // joined fields
  account_name?: string;
  bank_name?: string;
  savings_accounts?: { account_name: string; bank_name: string };
}

export interface StockHolding {
  id: string;
  user_id: string;
  ticker: string;
  company_name?: string;
  shares: number;
  avg_buy_price: number;
  currency?: string;
  is_active?: boolean;
  current_price?: number;
  added_at?: string;
  updated_at?: string;
}

export interface EarningsSnapshot {
  id: string;
  user_id: string;
  snapshot_date: string;
  savings_value?: number;
  savings_daily_earnings?: number;
  stocks_value?: number;
  stocks_daily_change?: number;
  total_value: number;
  created_at?: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: "success" | "alert" | "warning" | "info";
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}
export interface CheckingAccount {
  id: string;
  user_id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  currency: string;
  account_type?: string;
  notes?: string;
  is_active?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface CheckingHistory {
  id: string;
  account_id: string;
  user_id: string;
  old_balance: number;
  new_balance: number;
  change_reason?: string;
  recorded_at: string;
  account_name?: string;
  bank_name?: string;
}

export interface CryptoHolding {
  id: string;
  user_id: string;
  coin_id: string;
  coin_name: string;
  symbol: string;
  amount: number;
  avg_buy_price: number;
  currency?: string;
  is_active?: boolean;
  current_price?: number;
  added_at?: string;
  updated_at?: string;
}