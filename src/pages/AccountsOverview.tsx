import { useState, useEffect, useCallback } from "react";
import { Table2, RefreshCw, History, Eye, EyeOff } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { formatDate } from "@/lib/format";
import { EmptyState } from "@/components/EmptyState";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useNavigate } from "react-router-dom";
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

const HIDE_ALL_KEY = "fintrack_hide_all_balances";
const HIDDEN = "••••••";

async function fetchExchangeRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    const data = await res.json();
    return data.rates || {};
  } catch {
    return { EUR: 0.92, GBP: 0.79, USD: 1 };
  }
}

function formatWithCurrency(amount: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] || currency + " ";
  return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function AccountsOverview() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<CheckingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
  });
  const [hideAll, setHideAll] = useState<boolean>(
    () => localStorage.getItem(HIDE_ALL_KEY) === "true",
  );
  const workspaceId = getWorkspaceId();

  const toggleHideAll = () => {
    const next = !hideAll;
    setHideAll(next);
    localStorage.setItem(HIDE_ALL_KEY, String(next));
  };

  const fetchData = useCallback(
    async (silent = false) => {
      if (!workspaceId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      else setRefreshing(true);
      const { data, error } = await supabase
        .from("checking_accounts")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (error) toast.error("Failed to load accounts");
      else setAccounts(data || []);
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

  const totalInUSD = accounts.reduce(
    (sum, acc) => sum + acc.balance / (rates[acc.currency || "USD"] || 1),
    0,
  );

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
              {hideAll
                ? HIDDEN
                : `$${totalInUSD.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={toggleHideAll}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${hideAll ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"}`}
          >
            {hideAll ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            onClick={() => navigate("/accounts/history")}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            <History className="h-3.5 w-3.5" /> View Full History
          </button>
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
                    "Last Updated",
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
                      {hideAll
                        ? HIDDEN
                        : formatWithCurrency(
                            acc.balance,
                            acc.currency || "USD",
                          )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {hideAll
                        ? HIDDEN
                        : `$${(acc.balance / (rates[acc.currency || "USD"] || 1)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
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
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {acc.updated_at && acc.updated_at !== acc.created_at ? (
                        <span className="text-primary">
                          {formatDate(acc.updated_at)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      <button
                        onClick={() =>
                          navigate(`/accounts/history?account=${acc.id}`)
                        }
                        className="rounded px-2 py-1 text-[10px] font-medium text-indigo-400 transition-colors hover:bg-indigo-500/10"
                      >
                        History
                      </button>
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
                    {hideAll
                      ? HIDDEN
                      : `$${totalInUSD.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </td>
                  <td colSpan={5} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
