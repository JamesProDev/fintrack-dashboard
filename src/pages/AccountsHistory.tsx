import { useState, useEffect, useCallback } from "react";
import { Download, FileText, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { toast } from "sonner";

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£",
  CHF: "CHF ", AED: "AED ", SAR: "SAR ",
  JPY: "¥", CAD: "CA$", AUD: "A$",
};

function formatWithCurrency(amount: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] || currency + " ";
  return `${symbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

interface HistoryRow {
  id: string;
  account_name: string;
  bank_name: string;
  old_balance: number;
  new_balance: number;
  change_reason: string;
  recorded_at: string;
  currency: string;
}

export default function AccountsHistory() {
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const userId = getUserId();

  const fetchHistory = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase
      .from("checking_history")
      .select("*, checking_accounts(account_name, bank_name, currency)")
      .eq("user_id", userId)
      .order("recorded_at", { ascending: false });
    if (error) {
      toast.error("Failed to load history");
    } else {
      setHistory(
        (data || []).map((h: any) => ({
          id: h.id,
          account_name: h.checking_accounts?.account_name || "—",
          bank_name: h.checking_accounts?.bank_name || "—",
          old_balance: h.old_balance,
          new_balance: h.new_balance,
          change_reason: h.change_reason || "Manual update",
          recorded_at: h.recorded_at,
          currency: h.checking_accounts?.currency || "USD",
        }))
      );
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const filtered = history.filter(
    (h) =>
      !search ||
      h.account_name.toLowerCase().includes(search.toLowerCase()) ||
      h.bank_name.toLowerCase().includes(search.toLowerCase()) ||
      h.change_reason.toLowerCase().includes(search.toLowerCase())
  );

  // CSV Download
  const downloadCSV = () => {
    const headers = ["Account", "Bank", "Date", "Previous Balance", "New Balance", "Change", "Currency", "Reason"];
    const rows = filtered.map((h) => [
      h.account_name,
      h.bank_name,
      new Date(h.recorded_at).toLocaleDateString("en-US"),
      h.old_balance.toFixed(2),
      h.new_balance.toFixed(2),
      (h.new_balance - h.old_balance).toFixed(2),
      h.currency,
      h.change_reason,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fintrack-balance-history-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  };

  // PDF Download
  const downloadPDF = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const rows = filtered.map((h) => {
      const change = h.new_balance - h.old_balance;
      const isPositive = change >= 0;
      return `
        <tr>
          <td>${h.account_name}</td>
          <td>${h.bank_name}</td>
          <td>${new Date(h.recorded_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</td>
          <td>${formatWithCurrency(h.old_balance, h.currency)}</td>
          <td>${formatWithCurrency(h.new_balance, h.currency)}</td>
          <td style="color: ${isPositive ? "#10b981" : "#ef4444"}; font-weight: 600;">
            ${isPositive ? "+" : ""}${formatWithCurrency(Math.abs(change), h.currency)}
          </td>
          <td>${h.change_reason}</td>
        </tr>
      `;
    }).join("");

    const totalPositive = filtered.filter((h) => h.new_balance > h.old_balance).length;
    const totalNegative = filtered.filter((h) => h.new_balance < h.old_balance).length;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>FinTrack — Balance History Report</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            background: #ffffff;
            color: #1a1a2e;
            padding: 40px;
          }
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 32px;
            padding-bottom: 20px;
            border-bottom: 2px solid #10b981;
          }
          .logo {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .logo-icon {
            width: 36px;
            height: 36px;
            background: #10b981;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: 700;
            font-size: 16px;
          }
          .logo-text {
            font-size: 22px;
            font-weight: 700;
            color: #1a1a2e;
          }
          .report-meta {
            text-align: right;
            font-size: 12px;
            color: #64748b;
          }
          .report-title {
            font-size: 18px;
            font-weight: 600;
            color: #1a1a2e;
            margin-bottom: 4px;
          }
          .stats {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 16px;
            margin-bottom: 28px;
          }
          .stat-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 14px 16px;
          }
          .stat-label {
            font-size: 11px;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 4px;
          }
          .stat-value {
            font-size: 20px;
            font-weight: 700;
            color: #1a1a2e;
          }
          .stat-value.green { color: #10b981; }
          .stat-value.red { color: #ef4444; }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
          }
          thead tr {
            background: #f1f5f9;
          }
          th {
            padding: 10px 12px;
            text-align: left;
            font-weight: 600;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #64748b;
            border-bottom: 1px solid #e2e8f0;
          }
          td {
            padding: 10px 12px;
            border-bottom: 1px solid #f1f5f9;
            color: #334155;
            font-size: 12px;
          }
          tr:hover td { background: #f8fafc; }
          tr:last-child td { border-bottom: none; }
          .footer {
            margin-top: 32px;
            padding-top: 16px;
            border-top: 1px solid #e2e8f0;
            font-size: 11px;
            color: #94a3b8;
            display: flex;
            justify-content: space-between;
          }
          @media print {
            body { padding: 20px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">
            <div class="logo-icon">F</div>
            <span class="logo-text">FinTrack</span>
          </div>
          <div class="report-meta">
            <div class="report-title">Balance History Report</div>
            <div>Generated: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
            <div>${filtered.length} records</div>
          </div>
        </div>

        <div class="stats">
          <div class="stat-card">
            <div class="stat-label">Total Records</div>
            <div class="stat-value">${filtered.length}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Increases</div>
            <div class="stat-value green">${totalPositive}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Decreases</div>
            <div class="stat-value red">${totalNegative}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Bank</th>
              <th>Date</th>
              <th>Previous Balance</th>
              <th>New Balance</th>
              <th>Change</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>

        <div class="footer">
          <span>FinTrack — Personal Finance Dashboard</span>
          <span>Confidential — For personal use only</span>
        </div>

        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
    toast.success("PDF ready to print/save");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Balance History
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {filtered.length} records
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={downloadCSV}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={downloadPDF}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
          >
            <FileText className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">All Balance Changes</h3>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search account or reason..."
              className="rounded-md bg-muted py-1.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No balance history yet — edit a balance to start tracking
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {["Account", "Bank", "Date", "Previous Balance", "New Balance", "Change", "Reason"].map((h) => (
                    <th key={h} className="pb-2 pr-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((h) => {
                  const change = h.new_balance - h.old_balance;
                  const isPositive = change >= 0;
                  return (
                    <tr key={h.id} className="border-b border-border/50 transition-colors hover:bg-accent/30">
                      <td className="py-2.5 pr-4 text-xs font-medium text-foreground">{h.account_name}</td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">{h.bank_name}</td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">{formatDate(h.recorded_at)}</td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">{formatWithCurrency(h.old_balance, h.currency)}</td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">{formatWithCurrency(h.new_balance, h.currency)}</td>
                      <td className={`py-2.5 pr-4 text-xs font-medium ${isPositive ? "text-primary" : "text-destructive"}`}>
                        {isPositive ? "+" : ""}
                        {formatWithCurrency(Math.abs(change), h.currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">{h.change_reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}