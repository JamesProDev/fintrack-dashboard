import type { SavingsAccount, BalanceHistory, StockHolding, Notification } from "@/types/database";

export const mockSavings: SavingsAccount[] = [
  { id: "1", user_id: "u1", bank_name: "Chase", account_name: "High Yield Savings", balance: 45230.50, interest_rate: 4.5, created_at: "2024-01-15" },
  { id: "2", user_id: "u1", bank_name: "Ally Bank", account_name: "Emergency Fund", balance: 12800.00, interest_rate: 4.25, created_at: "2024-03-01" },
  { id: "3", user_id: "u1", bank_name: "Marcus", account_name: "Travel Fund", balance: 8420.75, interest_rate: 4.0, created_at: "2024-06-10" },
  { id: "4", user_id: "u1", bank_name: "Wealthfront", account_name: "House Down Payment", balance: 32150.00, interest_rate: 5.0, created_at: "2023-09-20" },
];

export const mockBalanceHistory: BalanceHistory[] = [
  { id: "b1", account_id: "1", previous_balance: 44800.00, new_balance: 45230.50, change_amount: 430.50, reason: "Monthly interest", created_at: "2026-03-01", account_name: "High Yield Savings", bank_name: "Chase" },
  { id: "b2", account_id: "2", previous_balance: 12500.00, new_balance: 12800.00, change_amount: 300.00, reason: "Deposit", created_at: "2026-02-28", account_name: "Emergency Fund", bank_name: "Ally Bank" },
  { id: "b3", account_id: "3", previous_balance: 9000.00, new_balance: 8420.75, change_amount: -579.25, reason: "Flight booking", created_at: "2026-02-25", account_name: "Travel Fund", bank_name: "Marcus" },
  { id: "b4", account_id: "4", previous_balance: 31500.00, new_balance: 32150.00, change_amount: 650.00, reason: "Monthly deposit", created_at: "2026-02-20", account_name: "House Down Payment", bank_name: "Wealthfront" },
  { id: "b5", account_id: "1", previous_balance: 44200.00, new_balance: 44800.00, change_amount: 600.00, reason: "Transfer from checking", created_at: "2026-02-15", account_name: "High Yield Savings", bank_name: "Chase" },
];

export const mockStocks: StockHolding[] = [
  { id: "s1", user_id: "u1", ticker: "AAPL", company_name: "Apple Inc.", shares: 25, avg_buy_price: 165.40, currency: "USD", current_price: 198.50 },
  { id: "s2", user_id: "u1", ticker: "MSFT", company_name: "Microsoft Corp.", shares: 15, avg_buy_price: 310.20, currency: "USD", current_price: 425.80 },
  { id: "s3", user_id: "u1", ticker: "GOOGL", company_name: "Alphabet Inc.", shares: 10, avg_buy_price: 128.50, currency: "USD", current_price: 175.30 },
  { id: "s4", user_id: "u1", ticker: "NVDA", company_name: "NVIDIA Corp.", shares: 8, avg_buy_price: 480.00, currency: "USD", current_price: 890.20 },
  { id: "s5", user_id: "u1", ticker: "TSLA", company_name: "Tesla Inc.", shares: 12, avg_buy_price: 245.00, currency: "USD", current_price: 178.40 },
  { id: "s6", user_id: "u1", ticker: "AMZN", company_name: "Amazon.com Inc.", shares: 20, avg_buy_price: 145.80, currency: "USD", current_price: 198.60 },
];

export const mockNotifications: Notification[] = [
  { id: "n1", user_id: "u1", type: "success", title: "Dividend Received", message: "AAPL dividend of $24.50 credited to your account", read: false, is_read: false, created_at: "2026-03-14T10:30:00Z" },
  { id: "n2", user_id: "u1", type: "alert", title: "TSLA Price Drop", message: "Tesla dropped 5.2% today — below your alert threshold", read: false, is_read: false, created_at: "2026-03-14T09:15:00Z" },
  { id: "n3", user_id: "u1", type: "info", title: "Monthly Report Ready", message: "Your February portfolio summary is available", read: false, is_read: false, created_at: "2026-03-13T18:00:00Z" },
  { id: "n4", user_id: "u1", type: "warning", title: "Interest Rate Change", message: "Ally Bank reduced HYSA rate from 4.5% to 4.25%", read: true, is_read: true, created_at: "2026-03-12T14:00:00Z" },
  { id: "n5", user_id: "u1", type: "success", title: "Goal Reached", message: "Emergency fund has reached your $12,500 target!", read: true, is_read: true, created_at: "2026-03-11T11:00:00Z" },
  { id: "n6", user_id: "u1", type: "info", title: "New Feature", message: "You can now track crypto holdings in FinTrack", read: true, is_read: true, created_at: "2026-03-10T08:00:00Z" },
];

export const mockPortfolioHistory = [
  { date: "Jan", value: 105400 },
  { date: "Feb", value: 108200 },
  { date: "Mar", value: 106800 },
  { date: "Apr", value: 112500 },
  { date: "May", value: 115300 },
  { date: "Jun", value: 113900 },
  { date: "Jul", value: 118700 },
  { date: "Aug", value: 120100 },
  { date: "Sep", value: 117800 },
  { date: "Oct", value: 122400 },
  { date: "Nov", value: 119600 },
  { date: "Dec", value: 124592 },
];

export const mockDailyHistory = [
  { date: "Mon", value: 123800 },
  { date: "Tue", value: 124100 },
  { date: "Wed", value: 123500 },
  { date: "Thu", value: 124300 },
  { date: "Fri", value: 124592 },
];

export const mockSparkline = [40, 42, 41, 44, 43, 45, 44, 46, 45, 47];
