import { useState, useEffect, useCallback } from "react";
import { Download, FileText, Search, X, ChevronDown } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { formatDate } from "@/lib/format";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useSearchParams } from "react-router-dom";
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

interface HistoryRow {
  id: string;
  account_id: string;
  account_name: string;
  bank_name: string;
  old_balance: number;
  new_balance: number;
  change_reason: string;
  recorded_at: string;
  currency: string;
  updated_by_name: string | null;
}

interface TransferRow {
  id: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  converted_amount: number;
  from_currency: string;
  to_currency: string;
  exchange_rate: number;
  note: string | null;
  transferred_at: string;
  from_account_name: string;
  from_bank_name: string;
  to_account_name: string;
  to_bank_name: string;
}

interface SendRow {
  id: string;
  from_account_id: string;
  from_account_name: string;
  from_bank_name: string;
  recipient_name: string;
  recipient_bank: string;
  amount: number;
  currency: string;
  note: string;
  status: string;
  sent_at: string;
}

interface AccountBasic {
  id: string;
  account_name: string;
  bank_name: string;
}

interface RawHistoryRow {
  id: string;
  account_id: string;
  old_balance: number;
  new_balance: number;
  change_reason: string | null;
  recorded_at: string;
  updated_by_name: string | null;
  checking_accounts: {
    account_name: string;
    bank_name: string;
    currency: string;
  } | null;
}

interface RawTransferRow {
  id: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  converted_amount: number;
  from_currency: string;
  to_currency: string;
  exchange_rate: number;
  note: string | null;
  transferred_at: string;
  from: { account_name: string; bank_name: string } | null;
  to: { account_name: string; bank_name: string } | null;
}

interface RawSendRow {
  id: string;
  from_account_id: string;
  recipient_name: string;
  recipient_bank: string;
  amount: number;
  currency: string;
  note: string | null;
  status: string;
  sent_at: string;
  from: { account_name: string; bank_name: string } | null;
}

export default function AccountsHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [sends, setSends] = useState<SendRow[]>([]);
  const [accounts, setAccounts] = useState<AccountBasic[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [transferSearch, setTransferSearch] = useState("");
  const [sendSearch, setSendSearch] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    searchParams.get("account") || "",
  );
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const workspaceId = getWorkspaceId();

  const fetchAccounts = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("checking_accounts")
      .select("id, account_name, bank_name")
      .eq("workspace_id", workspaceId)
      .order("bank_name", { ascending: true });
    setAccounts((data || []) as AccountBasic[]);
  }, [workspaceId]);

  const fetchHistory = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const [historyRes, transfersRes, sendsRes] = await Promise.all([
      supabase
        .from("checking_history")
        .select("*, checking_accounts(account_name, bank_name, currency)")
        .eq("checking_accounts.workspace_id", workspaceId)
        .order("recorded_at", { ascending: false }),
      supabase
        .from("account_transfers")
        .select(
          "*, from:from_account_id(account_name, bank_name), to:to_account_id(account_name, bank_name)",
        )
        .eq("workspace_id", workspaceId)
        .order("transferred_at", { ascending: false }),
      supabase
        .from("account_sends")
        .select("*, from:from_account_id(account_name, bank_name)")
        .eq("workspace_id", workspaceId)
        .order("sent_at", { ascending: false }),
    ]);

    if (!historyRes.error) {
      setHistory(
        ((historyRes.data as RawHistoryRow[]) || [])
          .filter((h) => h.checking_accounts !== null)
          .map((h) => ({
            id: h.id,
            account_id: h.account_id,
            account_name: h.checking_accounts?.account_name || "—",
            bank_name: h.checking_accounts?.bank_name || "—",
            old_balance: h.old_balance,
            new_balance: h.new_balance,
            change_reason: h.change_reason || "Manual update",
            recorded_at: h.recorded_at,
            currency: h.checking_accounts?.currency || "USD",
            updated_by_name: h.updated_by_name || null,
          })),
      );
    }

    if (!transfersRes.error) {
      setTransfers(
        ((transfersRes.data as RawTransferRow[]) || []).map((t) => ({
          id: t.id,
          from_account_id: t.from_account_id,
          to_account_id: t.to_account_id,
          amount: t.amount,
          converted_amount: t.converted_amount,
          from_currency: t.from_currency,
          to_currency: t.to_currency,
          exchange_rate: t.exchange_rate,
          note: t.note,
          transferred_at: t.transferred_at,
          from_account_name: t.from?.account_name || "—",
          from_bank_name: t.from?.bank_name || "—",
          to_account_name: t.to?.account_name || "—",
          to_bank_name: t.to?.bank_name || "—",
        })),
      );
    }

    if (!sendsRes.error) {
      setSends(
        ((sendsRes.data as RawSendRow[]) || []).map((s) => ({
          id: s.id,
          from_account_id: s.from_account_id,
          from_account_name: s.from?.account_name || "—",
          from_bank_name: s.from?.bank_name || "—",
          recipient_name: s.recipient_name,
          recipient_bank: s.recipient_bank,
          amount: s.amount,
          currency: s.currency,
          note: s.note || "—",
          status: s.status,
          sent_at: s.sent_at,
        })),
      );
    }

    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchHistory();
    }, [fetchHistory]),
  );

  useEffect(() => {
    fetchAccounts();
    fetchHistory();
  }, [fetchAccounts, fetchHistory]);

  useEffect(() => {
    const paramAccount = searchParams.get("account") || "";
    setSelectedAccountId(paramAccount);
  }, [searchParams]);

  const handleAccountFilter = (id: string) => {
    setSelectedAccountId(id);
    setDropdownOpen(false);
    if (id) setSearchParams({ account: id });
    else setSearchParams({});
  };

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);

  const filteredHistory = history.filter((h) => {
    const matchesAccount =
      !selectedAccountId || h.account_id === selectedAccountId;
    const matchesSearch =
      !search ||
      h.account_name.toLowerCase().includes(search.toLowerCase()) ||
      h.bank_name.toLowerCase().includes(search.toLowerCase()) ||
      h.change_reason.toLowerCase().includes(search.toLowerCase()) ||
      (h.updated_by_name || "").toLowerCase().includes(search.toLowerCase());
    return matchesAccount && matchesSearch;
  });

  const filteredTransfers = transfers.filter((t) => {
    const matchesAccount =
      !selectedAccountId ||
      t.from_account_id === selectedAccountId ||
      t.to_account_id === selectedAccountId;
    const matchesSearch =
      !transferSearch ||
      t.from_account_name
        .toLowerCase()
        .includes(transferSearch.toLowerCase()) ||
      t.to_account_name.toLowerCase().includes(transferSearch.toLowerCase()) ||
      (t.note || "").toLowerCase().includes(transferSearch.toLowerCase());
    return matchesAccount && matchesSearch;
  });

  const filteredSends = sends.filter((s) => {
    const matchesAccount =
      !selectedAccountId || s.from_account_id === selectedAccountId;
    const matchesSearch =
      !sendSearch ||
      s.recipient_name.toLowerCase().includes(sendSearch.toLowerCase()) ||
      s.recipient_bank.toLowerCase().includes(sendSearch.toLowerCase()) ||
      s.from_account_name.toLowerCase().includes(sendSearch.toLowerCase()) ||
      s.status.toLowerCase().includes(sendSearch.toLowerCase());
    return matchesAccount && matchesSearch;
  });

  const downloadHistoryCSV = () => {
    const headers = [
      "Account",
      "Bank",
      "Date",
      "Previous Balance",
      "New Balance",
      "Change",
      "Currency",
      "Reason",
      "Updated By",
    ];
    const rows = filteredHistory.map((h) => [
      h.account_name,
      h.bank_name,
      new Date(h.recorded_at).toLocaleDateString("en-US"),
      h.old_balance.toFixed(2),
      h.new_balance.toFixed(2),
      (h.new_balance - h.old_balance).toFixed(2),
      h.currency,
      h.change_reason,
      h.updated_by_name || "—",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fintrack-balance-history-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Balance history CSV downloaded");
  };

  const downloadTransfersCSV = () => {
    const headers = [
      "From Account",
      "From Bank",
      "To Account",
      "To Bank",
      "Amount Sent",
      "Amount Received",
      "Exchange Rate",
      "Note",
      "Date",
    ];
    const rows = filteredTransfers.map((t) => [
      t.from_account_name,
      t.from_bank_name,
      t.to_account_name,
      t.to_bank_name,
      formatWithCurrency(t.amount, t.from_currency),
      formatWithCurrency(t.converted_amount || t.amount, t.to_currency),
      t.from_currency !== t.to_currency
        ? Number(t.exchange_rate).toFixed(4)
        : "—",
      t.note || "—",
      new Date(t.transferred_at).toLocaleDateString("en-US"),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fintrack-transfer-history-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Transfer history CSV downloaded");
  };

  const downloadSendsCSV = () => {
    const headers = [
      "From Account",
      "From Bank",
      "Recipient",
      "Recipient Bank",
      "Amount",
      "Currency",
      "Note",
      "Status",
      "Date",
    ];
    const rows = filteredSends.map((s) => [
      s.from_account_name,
      s.from_bank_name,
      s.recipient_name,
      s.recipient_bank,
      s.amount.toFixed(2),
      s.currency,
      s.note,
      s.status,
      new Date(s.sent_at).toLocaleDateString("en-US"),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fintrack-send-history-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Send history CSV downloaded");
  };

  const downloadHistoryPDF = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const rows = filteredHistory
      .map((h) => {
        const change = h.new_balance - h.old_balance;
        const isPositive = change >= 0;
        return `<tr>
        <td>${h.account_name}</td><td>${h.bank_name}</td>
        <td>${new Date(h.recorded_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</td>
        <td>${formatWithCurrency(h.old_balance, h.currency)}</td>
        <td>${formatWithCurrency(h.new_balance, h.currency)}</td>
        <td style="color:${isPositive ? "#10b981" : "#ef4444"};font-weight:600">${isPositive ? "+" : ""}${formatWithCurrency(Math.abs(change), h.currency)}</td>
        <td>${h.change_reason}</td>
        <td style="color:#6366f1;font-weight:500">${h.updated_by_name || "—"}</td>
      </tr>`;
      })
      .join("");
    printWindow.document
      .write(`<!DOCTYPE html><html><head><title>FinTrack - Balance History</title>
    <style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,sans-serif;background:#fff;color:#1a1a2e;padding:40px}
    .header{display:flex;align-items:center;justify-content:space-between;margin-bottom:32px;padding-bottom:20px;border-bottom:2px solid #10b981}
    .logo{display:flex;align-items:center;gap:10px}.logo-icon{width:36px;height:36px;background:#10b981;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:16px}
    .logo-text{font-size:22px;font-weight:700}.report-meta{text-align:right;font-size:12px;color:#64748b}.report-title{font-size:18px;font-weight:600;margin-bottom:4px}
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:28px}.stat-card{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 16px}
    .stat-label{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px}.stat-value{font-size:20px;font-weight:700}
    table{width:100%;border-collapse:collapse;font-size:12px}thead tr{background:#f1f5f9}
    th{padding:10px 12px;text-align:left;font-weight:600;font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:#64748b;border-bottom:1px solid #e2e8f0}
    td{padding:10px 12px;border-bottom:1px solid #f1f5f9;color:#334155}tr:last-child td{border-bottom:none}
    .footer{margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;display:flex;justify-content:space-between}
    </style></head><body>
    <div class="header">
      <div class="logo"><div class="logo-icon">F</div><span class="logo-text">FinTrack</span></div>
      <div class="report-meta"><div class="report-title">Balance History Report${selectedAccount ? ` — ${selectedAccount.account_name}` : ""}</div>
      <div>Generated: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
      <div>${filteredHistory.length} records</div></div>
    </div>
    <div class="stats">
      <div class="stat-card"><div class="stat-label">Total Records</div><div class="stat-value">${filteredHistory.length}</div></div>
      <div class="stat-card"><div class="stat-label">Increases</div><div class="stat-value" style="color:#10b981">${filteredHistory.filter((h) => h.new_balance > h.old_balance).length}</div></div>
      <div class="stat-card"><div class="stat-label">Decreases</div><div class="stat-value" style="color:#ef4444">${filteredHistory.filter((h) => h.new_balance < h.old_balance).length}</div></div>
    </div>
    <table><thead><tr><th>Account</th><th>Bank</th><th>Date</th><th>Previous</th><th>New</th><th>Change</th><th>Reason</th><th>Updated By</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="footer"><span>FinTrack - Personal Finance Dashboard</span><span>Confidential</span></div>
    <script>window.onload=function(){window.print()}</script></body></html>`);
    printWindow.document.close();
    toast.success("PDF ready to print/save");
  };

  const downloadSendsPDF = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const statusColors: Record<string, string> = {
      pending: "#f59e0b",
      sent: "#10b981",
      declined: "#ef4444",
    };
    const rows = filteredSends
      .map(
        (s) => `<tr>
      <td>${s.from_account_name}<br/><span style="color:#64748b;font-size:11px">${s.from_bank_name}</span></td>
      <td>${s.recipient_name}</td><td>${s.recipient_bank}</td>
      <td style="color:#ef4444;font-weight:600">-${formatWithCurrency(s.amount, s.currency)}</td>
      <td>${s.note}</td>
      <td><span style="background:${statusColors[s.status]}20;color:${statusColors[s.status]};padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;text-transform:capitalize">${s.status}</span></td>
      <td>${new Date(s.sent_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</td>
    </tr>`,
      )
      .join("");
    printWindow.document
      .write(`<!DOCTYPE html><html><head><title>FinTrack - Send History</title>
    <style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,sans-serif;background:#fff;color:#1a1a2e;padding:40px}
    .header{display:flex;align-items:center;justify-content:space-between;margin-bottom:32px;padding-bottom:20px;border-bottom:2px solid #10b981}
    .logo{display:flex;align-items:center;gap:10px}.logo-icon{width:36px;height:36px;background:#10b981;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:16px}
    .logo-text{font-size:22px;font-weight:700}.report-meta{text-align:right;font-size:12px;color:#64748b}.report-title{font-size:18px;font-weight:600;margin-bottom:4px}
    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:28px}.stat-card{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 16px}
    .stat-label{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px}.stat-value{font-size:20px;font-weight:700}
    table{width:100%;border-collapse:collapse;font-size:12px}thead tr{background:#f1f5f9}
    th{padding:10px 12px;text-align:left;font-weight:600;font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:#64748b;border-bottom:1px solid #e2e8f0}
    td{padding:10px 12px;border-bottom:1px solid #f1f5f9;color:#334155;vertical-align:middle}tr:last-child td{border-bottom:none}
    .footer{margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;display:flex;justify-content:space-between}
    </style></head><body>
    <div class="header">
      <div class="logo"><div class="logo-icon">F</div><span class="logo-text">FinTrack</span></div>
      <div class="report-meta"><div class="report-title">Send History Report${selectedAccount ? ` — ${selectedAccount.account_name}` : ""}</div>
      <div>Generated: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
      <div>${filteredSends.length} records</div></div>
    </div>
    <div class="stats">
      <div class="stat-card"><div class="stat-label">Total</div><div class="stat-value">${filteredSends.length}</div></div>
      <div class="stat-card"><div class="stat-label">Sent</div><div class="stat-value" style="color:#10b981">${filteredSends.filter((s) => s.status === "sent").length}</div></div>
      <div class="stat-card"><div class="stat-label">Pending</div><div class="stat-value" style="color:#f59e0b">${filteredSends.filter((s) => s.status === "pending").length}</div></div>
      <div class="stat-card"><div class="stat-label">Declined</div><div class="stat-value" style="color:#ef4444">${filteredSends.filter((s) => s.status === "declined").length}</div></div>
    </div>
    <table><thead><tr><th>From Account</th><th>Recipient</th><th>Bank</th><th>Amount</th><th>Note</th><th>Status</th><th>Date</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="footer"><span>FinTrack - Personal Finance Dashboard</span><span>Confidential</span></div>
    <script>window.onload=function(){window.print()}</script></body></html>`);
    printWindow.document.close();
    toast.success("PDF ready to print/save");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {selectedAccount
              ? `${selectedAccount.account_name} — History`
              : "Account History"}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {filteredHistory.length} balance changes ·{" "}
            {filteredTransfers.length} transfers · {filteredSends.length} sends
            {selectedAccount && (
              <span className="ml-1 text-primary">
                — {selectedAccount.bank_name}
              </span>
            )}
          </p>
        </div>

        {/* Account Dropdown Filter */}
        <div className="relative">
          <button
            onClick={() => setDropdownOpen((p) => !p)}
            className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            {selectedAccount
              ? `${selectedAccount.bank_name} — ${selectedAccount.account_name}`
              : "All Accounts"}
            <ChevronDown
              className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${dropdownOpen ? "rotate-180" : ""}`}
            />
          </button>
          {dropdownOpen && (
            <div className="absolute right-0 top-full z-50 mt-1 min-w-56 rounded-lg border border-border bg-card shadow-elevation">
              <button
                onClick={() => handleAccountFilter("")}
                className={`flex w-full items-center px-3 py-2.5 text-left text-xs font-medium transition-colors hover:bg-accent ${!selectedAccountId ? "text-primary" : "text-foreground"}`}
              >
                All Accounts
              </button>
              <div className="border-t border-border" />
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => handleAccountFilter(acc.id)}
                  className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs transition-colors hover:bg-accent ${selectedAccountId === acc.id ? "text-primary font-medium" : "text-foreground"}`}
                >
                  <span>
                    {acc.bank_name} — {acc.account_name}
                  </span>
                  {selectedAccountId === acc.id && (
                    <X
                      className="h-3 w-3"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAccountFilter("");
                      }}
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Balance History */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            Balance History
            {filteredHistory.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {filteredHistory.length}
              </span>
            )}
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="rounded-md bg-muted py-1.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={downloadHistoryCSV}
              disabled={filteredHistory.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              onClick={downloadHistoryPDF}
              disabled={filteredHistory.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
        </div>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted" />
            ))}
          </div>
        ) : filteredHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No balance history
            {selectedAccount ? ` for ${selectedAccount.account_name}` : ""}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Account",
                    "Bank",
                    "Date",
                    "Previous Balance",
                    "New Balance",
                    "Change",
                    "Reason",
                    "Updated By",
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
                {filteredHistory.map((h) => {
                  const change = h.new_balance - h.old_balance;
                  const isPositive = change >= 0;
                  return (
                    <tr
                      key={h.id}
                      className="border-b border-border/50 transition-colors hover:bg-accent/30"
                    >
                      <td className="py-2.5 pr-4 text-xs font-medium text-foreground">
                        {h.account_name}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {h.bank_name}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {formatDate(h.recorded_at)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatWithCurrency(h.old_balance, h.currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatWithCurrency(h.new_balance, h.currency)}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-medium ${isPositive ? "text-primary" : "text-destructive"}`}
                      >
                        {isPositive ? "+" : ""}
                        {formatWithCurrency(Math.abs(change), h.currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {h.change_reason}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-medium text-indigo-400">
                        {h.updated_by_name || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transfer History */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            Transfer History
            {filteredTransfers.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {filteredTransfers.length}
              </span>
            )}
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={transferSearch}
                onChange={(e) => setTransferSearch(e.target.value)}
                placeholder="Search..."
                className="rounded-md bg-muted py-1.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={downloadTransfersCSV}
              disabled={filteredTransfers.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted" />
            ))}
          </div>
        ) : filteredTransfers.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No transfers
            {selectedAccount ? ` for ${selectedAccount.account_name}` : ""}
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
                {filteredTransfers.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      <p className="font-medium">{t.from_account_name}</p>
                      <p className="text-muted-foreground">
                        {t.from_bank_name}
                      </p>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      <p className="font-medium">{t.to_account_name}</p>
                      <p className="text-muted-foreground">{t.to_bank_name}</p>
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

      {/* Send History */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            Send History
            {filteredSends.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {filteredSends.length}
              </span>
            )}
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={sendSearch}
                onChange={(e) => setSendSearch(e.target.value)}
                placeholder="Search..."
                className="rounded-md bg-muted py-1.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={downloadSendsCSV}
              disabled={filteredSends.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              onClick={downloadSendsPDF}
              disabled={filteredSends.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
        </div>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted" />
            ))}
          </div>
        ) : filteredSends.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No sends
            {selectedAccount ? ` for ${selectedAccount.account_name}` : ""}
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
                {filteredSends.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs text-foreground">
                      <p className="font-medium">{s.from_account_name}</p>
                      <p className="text-muted-foreground">
                        {s.from_bank_name}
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
                      {s.note}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {formatDate(s.sent_at)}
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
