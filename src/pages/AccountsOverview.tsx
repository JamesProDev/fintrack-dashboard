import { useState, useEffect, useCallback } from "react";
import { Table2, RefreshCw } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { formatDate } from "@/lib/format";
import { EmptyState } from "@/components/EmptyState";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { CheckingAccount } from "@/types/database";
import { toast } from "sonner";

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  CHF: "CHF ",
  AED: "AED ",
  SAR: "SAR ",
  JPY: "¥",
  CAD: "CA$",
  AUD: "A$",
};

async function fetchExchangeRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    const data = await res.json();
    return data.rates || {};
  } catch (_) {
    return { EUR: 0.92, GBP: 0.79, USD: 1 };
  }
}

function formatWithCurrency(amount: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] || currency + " ";
  return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-500/10 text-amber-500",
    sent: "bg-primary/10 text-primary",
    declined: "bg-destructive/10 text-destructive",
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${styles[status] || "bg-muted text-muted-foreground"}`}
    >
      {status}
    </span>
  );
}

interface TransferRow {
  id: string;
  amount: number;
  converted_amount: number;
  from_currency: string;
  to_currency: string;
  exchange_rate: number;
  note: string | null;
  transferred_at: string;
  user_id: string;
  from: { account_name: string; bank_name: string; currency: string } | null;
  to: { account_name: string; bank_name: string; currency: string } | null;
}

interface SendRow {
  id: string;
  amount: number;
  currency: string;
  recipient_name: string;
  recipient_bank: string;
  note: string | null;
  status: string;
  sent_at: string;
  user_id: string;
  from: { account_name: string; bank_name: string } | null;
}

export default function AccountsOverview() {
  const [accounts, setAccounts] = useState<CheckingAccount[]>([]);
  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [sends, setSends] = useState<SendRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
  });
  const workspaceId = getWorkspaceId();

  const fetchData = useCallback(
    async (silent = false) => {
      if (!workspaceId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const [accountsRes, transfersRes, sendsRes] = await Promise.all([
        supabase
          .from("checking_accounts")
          .select("*")
          .eq("workspace_id", workspaceId)
          .eq("is_active", true)
          .order("created_at", { ascending: false }),
        supabase
          .from("account_transfers")
          .select(
            `*, from:from_account_id(account_name, bank_name, currency), to:to_account_id(account_name, bank_name, currency)`,
          )
          .eq("workspace_id", workspaceId)
          .order("transferred_at", { ascending: false })
          .limit(50),
        supabase
          .from("account_sends")
          .select(`*, from:from_account_id(account_name, bank_name)`)
          .eq("workspace_id", workspaceId)
          .order("sent_at", { ascending: false })
          .limit(50),
      ]);

      if (accountsRes.error) toast.error("Failed to load accounts");
      else setAccounts(accountsRes.data || []);
      if (!transfersRes.error)
        setTransfers((transfersRes.data || []) as TransferRow[]);
      if (!sendsRes.error) setSends((sendsRes.data || []) as SendRow[]);

      if (!silent) setLoading(false);
      else setRefreshing(false);
    },
    [workspaceId],
  );

  useRealtimeSync(
    useCallback(() => {
      fetchData(true);
    }, [fetchData]),
  );

  useEffect(() => {
    fetchData();
    fetchExchangeRates().then(setRates);
  }, [fetchData]);

  const totalInUSD = accounts.reduce((sum, acc) => {
    const rate = rates[acc.currency || "USD"] || 1;
    return sum + acc.balance / rate;
  }, 0);

  const handleUpdateSendStatus = async (id: string, status: string) => {
    const { error } = await supabase
      .from("account_sends")
      .update({ status })
      .eq("id", id);
    if (error) {
      toast.error("Failed to update status");
      return;
    }
    setSends((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    const send = sends.find((s) => s.id === id);
    if (send) {
      await supabase.from("notifications").insert({
        user_id: send.user_id,
        workspace_id: workspaceId,
        title: `Send ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        message: `Payment of ${formatWithCurrency(send.amount, send.currency)} to ${send.recipient_name} at ${send.recipient_bank} is now ${status}.`,
        type:
          status === "sent"
            ? "success"
            : status === "declined"
              ? "alert"
              : "info",
        is_read: false,
      });
    }
    toast.success(`Status updated to ${status}`);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Accounts Overview
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Combined total:{" "}
            <span className="text-lg font-semibold text-primary">
              $
              {totalInUSD.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{" "}
              USD
            </span>
          </p>
        </div>
        <button
          onClick={() => fetchData(true)}
          disabled={refreshing}
          className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />{" "}
          Refresh
        </button>
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <h3 className="mb-4 text-sm font-medium text-foreground">
          All Accounts
        </h3>
        {accounts.length === 0 ? (
          <EmptyState
            icon={Table2}
            title="No accounts yet"
            description="Add accounts from the Accounts page"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Bank",
                    "Account Name",
                    "Type",
                    "Balance",
                    "In USD",
                    "Currency",
                    "Notes",
                    "Created",
                  ].map((h) => (
                    <th
                      key={h}
                      className="pb-2 pr-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {accounts.map((acc) => (
                  <tr
                    key={acc.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs font-medium text-foreground">
                      {acc.bank_name}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      {acc.account_name}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {acc.account_type || "checking"}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      {formatWithCurrency(acc.balance, acc.currency || "USD")}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      $
                      {(
                        acc.balance / (rates[acc.currency || "USD"] || 1)
                      ).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {acc.currency || "USD"}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {acc.notes || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {formatDate(acc.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <td
                    colSpan={4}
                    className="py-2.5 pr-4 text-xs font-medium text-foreground"
                  >
                    Total
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-bold text-primary">
                    $
                    {totalInUSD.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            Transfer History
            {transfers.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {transfers.length}
              </span>
            )}
          </h3>
        </div>
        {transfers.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No transfers yet
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "From",
                    "To",
                    "Amount Sent",
                    "Amount Received",
                    "Exchange Rate",
                    "Note",
                    "Date",
                  ].map((h) => (
                    <th
                      key={h}
                      className="pb-2 pr-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {transfers.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      <p className="font-medium">
                        {t.from?.account_name || "—"}
                      </p>
                      <p className="text-muted-foreground">
                        {t.from?.bank_name}
                      </p>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      <p className="font-medium">{t.to?.account_name || "—"}</p>
                      <p className="text-muted-foreground">{t.to?.bank_name}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-medium text-destructive">
                      -{formatWithCurrency(t.amount, t.from_currency)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-medium text-primary">
                      +
                      {formatWithCurrency(
                        t.converted_amount || t.amount,
                        t.to_currency,
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {t.from_currency !== t.to_currency
                        ? Number(t.exchange_rate).toFixed(4)
                        : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {t.note || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {formatDate(t.transferred_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            Send History
            {sends.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {sends.length}
              </span>
            )}
          </h3>
        </div>
        {sends.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No sends yet
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "From Account",
                    "Recipient",
                    "Bank",
                    "Amount",
                    "Note",
                    "Status",
                    "Date",
                    "Actions",
                  ].map((h) => (
                    <th
                      key={h}
                      className="pb-2 pr-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sends.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      <p className="font-medium">
                        {s.from?.account_name || "—"}
                      </p>
                      <p className="text-muted-foreground">
                        {s.from?.bank_name}
                      </p>
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-medium text-foreground">
                      {s.recipient_name}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {s.recipient_bank}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-medium text-destructive">
                      -{formatWithCurrency(s.amount, s.currency)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {s.note || "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {formatDate(s.sent_at)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="flex gap-1">
                        {["pending", "sent", "declined"]
                          .filter((st) => st !== s.status)
                          .map((st) => (
                            <button
                              key={st}
                              onClick={() => handleUpdateSendStatus(s.id, st)}
                              className={`rounded px-2 py-1 text-[10px] font-medium capitalize transition-colors ${
                                st === "sent"
                                  ? "bg-primary/10 text-primary hover:bg-primary/20"
                                  : st === "declined"
                                    ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
                                    : "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
