import { supabase } from "@/lib/supabase";

function getUserId(): string | null {
  return localStorage.getItem("fintrack_user_id");
}

function getWorkspaceId(): string | null {
  return localStorage.getItem("fintrack_workspace_id");
}

function getFullName(): string | null {
  return localStorage.getItem("fintrack_full_name");
}

async function createNotification(
  title: string,
  message: string,
  type: "success" | "info" | "warning" | "alert"
) {
  const userId = getUserId();
  const workspaceId = getWorkspaceId();
  if (!userId || !workspaceId) return;
  await supabase.from("notifications").insert({
    user_id: userId,
    workspace_id: workspaceId,
    title,
    message,
    type,
    is_read: false,
  });
}

async function logActivity(
  action: string,
  entityType: string,
  entityName: string,
  details: string
) {
  const userId = getUserId();
  const workspaceId = getWorkspaceId();
  const userName = getFullName() || "Unknown";
  if (!userId || !workspaceId) return;
  await supabase.from("activity_log").insert({
    workspace_id: workspaceId,
    user_id: userId,
    user_name: userName,
    action,
    entity_type: entityType,
    entity_name: entityName,
    details,
  });
}

export const notify = {
  checkingAdded: async (bankName: string, accountName: string, balance: number) => {
    await createNotification("Account Added", `${accountName} at ${bankName} added with balance ${balance.toLocaleString()}.`, "success");
    await logActivity("added", "checking_account", accountName, `Added checking account ${accountName} at ${bankName}`);
  },
  checkingDeleted: async (accountName: string, bankName: string) => {
    await createNotification("Account Deleted", `${accountName} at ${bankName} has been removed.`, "alert");
    await logActivity("deleted", "checking_account", accountName, `Deleted checking account ${accountName} at ${bankName}`);
  },
  checkingUpdated: async (accountName: string, oldBalance: number, newBalance: number) => {
    const diff = newBalance - oldBalance;
    await createNotification("Balance Updated", `${accountName} balance changed by ${diff >= 0 ? "+" : ""}${diff.toLocaleString()}.`, "info");
    await logActivity("updated", "checking_account", accountName, `Updated balance of ${accountName} from ${oldBalance} to ${newBalance}`);
  },
  accountAdded: async (bankName: string, accountName: string, balance: number) => {
    await createNotification("Savings Account Added", `${accountName} at ${bankName} added with balance ${balance.toLocaleString()}.`, "success");
    await logActivity("added", "savings_account", accountName, `Added savings account ${accountName} at ${bankName}`);
  },
  accountDeleted: async (accountName: string, bankName: string) => {
    await createNotification("Savings Account Deleted", `${accountName} at ${bankName} has been removed.`, "alert");
    await logActivity("deleted", "savings_account", accountName, `Deleted savings account ${accountName} at ${bankName}`);
  },
  balanceUpdated: async (accountName: string, oldBalance: number, newBalance: number) => {
    const diff = newBalance - oldBalance;
    await createNotification("Savings Balance Updated", `${accountName} balance changed by ${diff >= 0 ? "+" : ""}${diff.toLocaleString()}.`, "info");
    await logActivity("updated", "savings_account", accountName, `Updated savings balance of ${accountName} from ${oldBalance} to ${newBalance}`);
  },
  stockAdded: async (ticker: string, shares: number) => {
    await createNotification("Stock Added", `${shares} shares of ${ticker} added to portfolio.`, "success");
    await logActivity("added", "stock", ticker, `Added ${shares} shares of ${ticker}`);
  },
  stockDeleted: async (ticker: string) => {
    await createNotification("Stock Removed", `${ticker} has been removed from portfolio.`, "alert");
    await logActivity("deleted", "stock", ticker, `Removed ${ticker} from portfolio`);
  },
  stockUpdated: async (ticker: string) => {
    await createNotification("Stock Updated", `${ticker} position has been updated.`, "info");
    await logActivity("updated", "stock", ticker, `Updated ${ticker} position`);
  },
  cryptoAdded: async (symbol: string, amount: number) => {
    await createNotification("Crypto Added", `${amount} ${symbol} added to portfolio.`, "success");
    await logActivity("added", "crypto", symbol, `Added ${amount} ${symbol} to portfolio`);
  },
  cryptoDeleted: async (symbol: string) => {
    await createNotification("Crypto Removed", `${symbol} has been removed from portfolio.`, "alert");
    await logActivity("deleted", "crypto", symbol, `Removed ${symbol} from portfolio`);
  },
  cryptoUpdated: async (symbol: string) => {
    await createNotification("Crypto Updated", `${symbol} position has been updated.`, "info");
    await logActivity("updated", "crypto", symbol, `Updated ${symbol} position`);
  },
  addedToFavorites: async (ticker: string) => {
    await createNotification("Added to Favorites", `${ticker} added to favorites.`, "info");
    await logActivity("added", "favorite", ticker, `Added ${ticker} to favorites`);
  },
  removedFromFavorites: async (ticker: string) => {
    await createNotification("Removed from Favorites", `${ticker} removed from favorites.`, "info");
    await logActivity("deleted", "favorite", ticker, `Removed ${ticker} from favorites`);
  },
};
