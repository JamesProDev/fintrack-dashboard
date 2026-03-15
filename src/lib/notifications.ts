import { supabase } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";

type NotificationType = "success" | "info" | "warning" | "alert";

export async function createNotification(
  title: string,
  message: string,
  type: NotificationType = "info"
) {
  const userId = getUserId();
  if (!userId) return;

  await supabase.from("notifications").insert({
    user_id: userId,
    title,
    message,
    type,
    is_read: false,
  });
}

export const notify = {
  // Savings notifications
  accountAdded: (bankName: string, accountName: string, balance: number) =>
    createNotification(
      "Account Added",
      `${accountName} at ${bankName} added with balance $${balance.toLocaleString()}.`,
      "success"
    ),

  accountDeleted: (accountName: string, bankName: string) =>
    createNotification(
      "Account Removed",
      `${accountName} at ${bankName} has been removed.`,
      "warning"
    ),

  balanceUpdated: (accountName: string, oldBalance: number, newBalance: number) => {
    const change = newBalance - oldBalance;
    const direction = change >= 0 ? "increased" : "decreased";
    return createNotification(
      "Balance Updated",
      `${accountName} balance ${direction} by $${Math.abs(change).toLocaleString()} to $${newBalance.toLocaleString()}.`,
      change >= 0 ? "success" : "alert"
    );
  },

  // Stock notifications
  stockAdded: (ticker: string, shares: number) =>
    createNotification(
      "Stock Added",
      `${shares} shares of ${ticker} added to your portfolio.`,
      "success"
    ),

  stockDeleted: (ticker: string) =>
    createNotification(
      "Stock Removed",
      `${ticker} has been removed from your portfolio.`,
      "warning"
    ),

  stockUpdated: (ticker: string) =>
    createNotification(
      "Stock Updated",
      `Your ${ticker} holding has been updated.`,
      "info"
    ),

  // Crypto notifications
  cryptoAdded: (symbol: string, amount: number, coinName: string) =>
    createNotification(
      "Crypto Added",
      `${amount} ${symbol} (${coinName}) added to your crypto portfolio.`,
      "success"
    ),

  cryptoDeleted: (symbol: string, coinName: string) =>
    createNotification(
      "Crypto Removed",
      `${symbol} (${coinName}) has been removed from your portfolio.`,
      "warning"
    ),

  cryptoUpdated: (symbol: string, amount: number) =>
    createNotification(
      "Crypto Updated",
      `Your ${symbol} holding has been updated to ${amount} coins.`,
      "info"
    ),

  // Checking account notifications
  checkingAdded: (bankName: string, accountName: string, balance: number) =>
    createNotification(
      "Checking Account Added",
      `${accountName} at ${bankName} added with balance $${balance.toLocaleString()}.`,
      "success"
    ),

  checkingDeleted: (accountName: string, bankName: string) =>
    createNotification(
      "Checking Account Removed",
      `${accountName} at ${bankName} has been removed.`,
      "warning"
    ),

  checkingUpdated: (accountName: string, oldBalance: number, newBalance: number) => {
    const change = newBalance - oldBalance;
    const direction = change >= 0 ? "increased" : "decreased";
    return createNotification(
      "Checking Balance Updated",
      `${accountName} balance ${direction} by $${Math.abs(change).toLocaleString()} to $${newBalance.toLocaleString()}.`,
      change >= 0 ? "success" : "alert"
    );
  },

  // Market notifications
  addedToFavorites: (ticker: string) =>
    createNotification(
      "Added to Favorites",
      `${ticker} has been added to your market favorites.`,
      "info"
    ),

  removedFromFavorites: (ticker: string) =>
    createNotification(
      "Removed from Favorites",
      `${ticker} has been removed from your market favorites.`,
      "info"
    ),
};