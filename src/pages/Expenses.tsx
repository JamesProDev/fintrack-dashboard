import { useState, useEffect, useCallback, useRef } from "react";
import {
  Plus,
  X,
  Download,
  FileText,
  Search,
  ChevronDown,
  Receipt,
  TrendingDown,
  Repeat,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId, getFullName } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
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

const DEFAULT_CATEGORIES = ["Subscriptions"];

const CATEGORY_COLORS: Record<string, string> = {
  Subscriptions: "bg-purple-500/10 text-purple-400",
};

function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || "bg-primary/10 text-primary";
}

function formatWithCurrency(amount: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] || currency + " ";
  return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

interface CheckingAccount {
  id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  currency: string;
}

interface Expense {
  id: string;
  account_id: string | null;
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  expense_date: string;
  deduct_from_balance: boolean;
  is_recurring: boolean;
  recurrence_interval: string | null;
  is_processed: boolean;
  added_by_name: string | null;
  created_at: string;
  account?: { account_name: string; bank_name: string } | null;
}

interface RawExpense {
  id: string;
  account_id: string | null;
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  expense_date: string;
  deduct_from_balance: boolean;
  is_recurring: boolean;
  recurrence_interval: string | null;
  is_processed: boolean;
  added_by_name: string | null;
  created_at: string;
  checking_accounts: { account_name: string; bank_name: string } | null;
}

function Toggle({
  enabled,
  onToggle,
  label,
  sublabel,
  color = "primary",
}: {
  enabled: boolean;
  onToggle: () => void;
  label: string;
  sublabel?: string;
  color?: "primary" | "indigo";
}) {
  const trackColor =
    color === "indigo"
      ? enabled
        ? "bg-indigo-500"
        : "bg-muted-foreground/25"
      : enabled
        ? "bg-primary"
        : "bg-muted-foreground/25";
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">{label}</p>
        {sublabel && (
          <p className="mt-0.5 text-[11px] text-muted-foreground">{sublabel}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onToggle}
        className={`relative shrink-0 h-6 w-11 rounded-full transition-colors duration-200 focus:outline-none ${trackColor}`}
        role="switch"
        aria-checked={enabled}
      >
        <span
          className={`absolute top-[4px] left-[4px] h-[16px] w-[16px] rounded-full bg-white shadow-sm transition-transform duration-200 ${enabled ? "translate-x-[20px]" : "translate-x-0"}`}
        />
      </button>
    </div>
  );
}

function CategorySelector({
  value,
  onChange,
  categories,
}: {
  value: string;
  onChange: (val: string) => void;
  categories: string[];
}) {
  const [mode, setMode] = useState<"select" | "new">("select");
  const [newCatInput, setNewCatInput] = useState("");
  const allCats = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...categories]),
  ).sort();

  useEffect(() => {
    if (value && !allCats.includes(value)) {
      setMode("new");
      setNewCatInput(value);
    }
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode("select")}
          className={`flex-1 rounded-lg border py-2 text-xs font-medium transition-colors ${mode === "select" ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted text-muted-foreground hover:bg-accent"}`}
        >
          Choose existing
        </button>
        <button
          type="button"
          onClick={() => setMode("new")}
          className={`flex-1 rounded-lg border py-2 text-xs font-medium transition-colors ${mode === "new" ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted text-muted-foreground hover:bg-accent"}`}
        >
          New category
        </button>
      </div>
      {mode === "select" ? (
        <div className="relative">
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Select category</option>
            {allCats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M2 4l4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      ) : (
        <input
          type="text"
          value={newCatInput}
          onChange={(e) => {
            setNewCatInput(e.target.value);
            onChange(e.target.value);
          }}
          placeholder="e.g. Gym, Insurance, etc."
          className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      )}
    </div>
  );
}

function Modal({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-card p-6 shadow-elevation animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Expenses() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [accounts, setAccounts] = useState<CheckingAccount[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterAccount, setFilterAccount] = useState("all");
  const [filterMonth, setFilterMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState({
    account_id: "",
    amount: "",
    category: "",
    description: "",
    expense_date: new Date().toISOString().split("T")[0],
    deduct_from_balance: false,
    is_recurring: false,
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        categoryRef.current &&
        !categoryRef.current.contains(e.target as Node)
      ) {
        setCategoryDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchCategories = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("expense_categories")
      .select("name")
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true });
    setCategories((data || []).map((c: { name: string }) => c.name));
  }, [workspaceId]);

  const saveNewCategory = useCallback(
    async (name: string) => {
      if (!workspaceId || !name.trim()) return;
      const allKnown = Array.from(
        new Set([...DEFAULT_CATEGORIES, ...categories]),
      );
      if (allKnown.includes(name.trim())) return;
      await supabase
        .from("expense_categories")
        .upsert(
          { workspace_id: workspaceId, name: name.trim() },
          { onConflict: "workspace_id,name" },
        )
        .select();
      fetchCategories();
    },
    [workspaceId, categories, fetchCategories],
  );

  const fetchAccounts = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("checking_accounts")
      .select("id, bank_name, account_name, balance, currency")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("bank_name", { ascending: true });
    setAccounts((data || []) as CheckingAccount[]);
  }, [workspaceId]);

  const fetchExpenses = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("expenses")
      .select("*, checking_accounts(account_name, bank_name)")
      .eq("workspace_id", workspaceId)
      .order("expense_date", { ascending: false });
    if (error) toast.error("Failed to load expenses: " + error.message);
    else {
      setExpenses(
        ((data || []) as RawExpense[]).map((e) => ({
          ...e,
          account: e.checking_accounts,
        })),
      );
    }
    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchExpenses();
      fetchAccounts();
      fetchCategories();
    }, [fetchExpenses, fetchAccounts, fetchCategories]),
  );

  useEffect(() => {
    fetchExpenses();
    fetchAccounts();
    fetchCategories();
  }, [fetchExpenses, fetchAccounts, fetchCategories]);

  const handleAdd = async () => {
    if (!userId || !workspaceId) return;
    if (!form.amount || parseFloat(form.amount) <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (!form.category.trim()) {
      toast.error("Select or enter a category");
      return;
    }
    if (!form.expense_date) {
      toast.error("Enter a date");
      return;
    }
    setSaving(true);

    const selectedAccount = accounts.find((a) => a.id === form.account_id);
    const today = new Date().toISOString().split("T")[0];
    const expenseIsNowOrPast = form.expense_date <= today;
    const shouldDeductNow =
      form.deduct_from_balance &&
      form.account_id &&
      selectedAccount &&
      !form.is_recurring &&
      expenseIsNowOrPast;
    const shouldDeductLater =
      form.deduct_from_balance &&
      form.account_id &&
      selectedAccount &&
      !form.is_recurring &&
      !expenseIsNowOrPast;

    // Deduct immediately if date is today or in the past
    if (shouldDeductNow) {
      if (selectedAccount.balance < parseFloat(form.amount)) {
        toast.error(
          `Insufficient balance. Available: ${formatWithCurrency(selectedAccount.balance, selectedAccount.currency)}`,
        );
        setSaving(false);
        return;
      }
      const newBalance = parseFloat(
        (selectedAccount.balance - parseFloat(form.amount)).toFixed(2),
      );
      const { error: deductError } = await supabase
        .from("checking_accounts")
        .update({ balance: newBalance })
        .eq("id", form.account_id)
        .eq("workspace_id", workspaceId);
      if (deductError) {
        toast.error("Failed to deduct balance: " + deductError.message);
        setSaving(false);
        return;
      }
      await supabase.from("checking_history").insert({
        account_id: form.account_id,
        user_id: userId,
        old_balance: selectedAccount.balance,
        new_balance: newBalance,
        change_reason: `Expense — ${form.description || form.category}`,
        updated_by_name: getFullName(),
        recorded_at: new Date().toISOString(),
      });
    }

    await saveNewCategory(form.category);

    // is_processed = true if we already deducted, false if scheduler should handle it
    const isProcessed = shouldDeductNow || !form.deduct_from_balance;

    const { error } = await supabase.from("expenses").insert({
      workspace_id: workspaceId,
      user_id: userId,
      account_id: form.account_id || null,
      amount: parseFloat(form.amount),
      currency: selectedAccount?.currency || "USD",
      category: form.category.trim(),
      description: form.description.trim() || null,
      expense_date: form.expense_date,
      deduct_from_balance: form.deduct_from_balance,
      is_recurring: form.is_recurring,
      recurrence_interval: form.is_recurring ? "monthly" : null,
      is_processed: isProcessed,
      added_by_name: getFullName(),
    });

    if (error) {
      toast.error("Failed to add expense: " + error.message);
      setSaving(false);
      return;
    }

    await supabase.from("notifications").insert({
      user_id: userId,
      workspace_id: workspaceId,
      title: "Expense Recorded",
      message: `${formatWithCurrency(parseFloat(form.amount), selectedAccount?.currency || "USD")} — ${form.description || form.category} (${form.category})${selectedAccount ? ` from ${selectedAccount.bank_name} ${selectedAccount.account_name}` : ""}${shouldDeductNow ? " — balance deducted" : shouldDeductLater ? " — will deduct on " + form.expense_date : ""}`,
      type: "info",
      is_read: false,
    });

    if (shouldDeductNow) toast.success("Expense added and balance deducted");
    else if (shouldDeductLater)
      toast.success(
        `Expense saved — balance will deduct on ${form.expense_date}`,
      );
    else toast.success("Expense added");

    setAddModal(false);
    setForm({
      account_id: "",
      amount: "",
      category: "",
      description: "",
      expense_date: new Date().toISOString().split("T")[0],
      deduct_from_balance: false,
      is_recurring: false,
    });
    fetchExpenses();
    fetchAccounts();
    fetchCategories();
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete expense");
      return;
    }
    toast.success("Expense deleted");
    setDeleteConfirm(null);
    fetchExpenses();
  };

  const filteredExpenses = expenses.filter((e) => {
    const matchesSearch =
      !search ||
      (e.description || "").toLowerCase().includes(search.toLowerCase()) ||
      e.category.toLowerCase().includes(search.toLowerCase()) ||
      (e.account?.account_name || "")
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (e.account?.bank_name || "")
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (e.added_by_name || "").toLowerCase().includes(search.toLowerCase());
    const matchesCategory =
      filterCategory === "all" || e.category === filterCategory;
    const matchesAccount =
      filterAccount === "all" || e.account_id === filterAccount;
    const matchesMonth = !filterMonth || e.expense_date.startsWith(filterMonth);
    return matchesSearch && matchesCategory && matchesAccount && matchesMonth;
  });

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const thisMonthExpenses = expenses.filter((e) =>
    e.expense_date.startsWith(currentMonth),
  );
  const thisMonthTotal = thisMonthExpenses.reduce(
    (sum, e) => sum + Number(e.amount),
    0,
  );
  const totalFiltered = filteredExpenses.reduce(
    (sum, e) => sum + Number(e.amount),
    0,
  );

  const allCategories = Array.from(
    new Set([
      ...DEFAULT_CATEGORIES,
      ...categories,
      ...expenses.map((e) => e.category),
    ]),
  ).sort();

  const categoryBreakdown = allCategories
    .map((cat) => ({
      category: cat,
      total: filteredExpenses
        .filter((e) => e.category === cat)
        .reduce((sum, e) => sum + Number(e.amount), 0),
      count: filteredExpenses.filter((e) => e.category === cat).length,
    }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  const topCategory =
    thisMonthExpenses.length > 0
      ? allCategories
          .map((cat) => ({
            cat,
            total: thisMonthExpenses
              .filter((e) => e.category === cat)
              .reduce((s, e) => s + Number(e.amount), 0),
          }))
          .sort((a, b) => b.total - a.total)[0]?.cat
      : null;

  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    return { val, label };
  });

  const downloadCSV = () => {
    const headers = [
      "Date",
      "Description",
      "Category",
      "Account",
      "Bank",
      "Amount",
      "Currency",
      "Deducted",
      "Recurring",
      "Processed",
      "Added By",
    ];
    const rows = filteredExpenses.map((e) => [
      e.expense_date,
      e.description || "—",
      e.category,
      e.account?.account_name || "—",
      e.account?.bank_name || "—",
      e.amount.toFixed(2),
      e.currency,
      e.deduct_from_balance ? "Yes" : "No",
      e.is_recurring ? "Monthly" : "No",
      e.is_processed ? "Yes" : "Pending",
      e.added_by_name || "—",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fintrack-expenses-${filterMonth || "all"}-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Expenses CSV downloaded");
  };

  const downloadPDF = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const rows = filteredExpenses
      .map(
        (e) => `<tr>
      <td>${e.expense_date}</td>
      <td>${e.description || "—"}</td>
      <td><span style="background:#6366f120;color:#6366f1;padding:2px 8px;border-radius:999px;font-size:11px">${e.category}</span></td>
      <td>${e.account ? `${e.account.bank_name} — ${e.account.account_name}` : "—"}</td>
      <td style="color:#ef4444;font-weight:600">-${formatWithCurrency(e.amount, e.currency)}</td>
      <td>${e.deduct_from_balance ? "Yes" : "No"}</td>
      <td style="color:#64748b;font-size:11px">${e.added_by_name || "—"}</td>
    </tr>`,
      )
      .join("");
    printWindow.document
      .write(`<!DOCTYPE html><html><head><title>FinTrack - Expenses</title>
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
      <div class="report-meta"><div class="report-title">Expense Report</div>
      <div>Generated: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
      <div>${filteredExpenses.length} expenses</div></div>
    </div>
    <div class="stats">
      <div class="stat-card"><div class="stat-label">Total Expenses</div><div class="stat-value">${filteredExpenses.length}</div></div>
      <div class="stat-card"><div class="stat-label">Total Amount</div><div class="stat-value" style="color:#ef4444">$${totalFiltered.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div></div>
      <div class="stat-card"><div class="stat-label">Top Category</div><div class="stat-value" style="font-size:14px">${categoryBreakdown[0]?.category || "—"}</div></div>
    </div>
    <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Account</th><th>Amount</th><th>Deducted</th><th>Added By</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="footer"><span>FinTrack - Personal Finance Dashboard</span><span>Confidential</span></div>
    <script>window.onload=function(){window.print()}</script></body></html>`);
    printWindow.document.close();
    toast.success("PDF ready to print/save");
  };

  const selectedAccount = accounts.find((a) => a.id === form.account_id);
  const today = new Date().toISOString().split("T")[0];
  const expenseIsNowOrPast = form.expense_date <= today;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Expenses
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            This month:{" "}
            <span className="font-semibold text-destructive">
              $
              {thisMonthTotal.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            {topCategory && (
              <span className="ml-2 text-muted-foreground">
                · Top: {topCategory}
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => setAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> Add Expense
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="flex items-center gap-2 mb-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/10">
              <TrendingDown className="h-4 w-4 text-destructive" />
            </div>
            <p className="text-xs text-muted-foreground">This Month Total</p>
          </div>
          <p className="text-2xl font-bold text-destructive">
            $
            {thisMonthTotal.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {thisMonthExpenses.length} expense
            {thisMonthExpenses.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="flex items-center gap-2 mb-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
              <Receipt className="h-4 w-4 text-amber-500" />
            </div>
            <p className="text-xs text-muted-foreground">Top Category</p>
          </div>
          <p className="text-lg font-bold text-foreground">
            {topCategory || "—"}
          </p>
          {topCategory && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              $
              {thisMonthExpenses
                .filter((e) => e.category === topCategory)
                .reduce((s, e) => s + Number(e.amount), 0)
                .toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{" "}
              this month
            </p>
          )}
        </div>
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="flex items-center gap-2 mb-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Repeat className="h-4 w-4 text-primary" />
            </div>
            <p className="text-xs text-muted-foreground">Recurring Monthly</p>
          </div>
          <p className="text-2xl font-bold text-foreground">
            {expenses.filter((e) => e.is_recurring).length}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            active recurring expenses
          </p>
        </div>
      </div>

      {/* Category Breakdown */}
      {categoryBreakdown.length > 0 && (
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <h3 className="mb-4 text-sm font-medium text-foreground">
            Breakdown
            <span className="ml-2 text-[11px] font-normal text-muted-foreground">
              {filterMonth
                ? monthOptions.find((m) => m.val === filterMonth)?.label
                : "All time"}
            </span>
          </h3>
          <div className="space-y-3">
            {categoryBreakdown.map((c) => {
              const pct =
                totalFiltered > 0 ? (c.total / totalFiltered) * 100 : 0;
              return (
                <div key={c.category}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${getCategoryColor(c.category)}`}
                      >
                        {c.category}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {c.count} expense{c.count !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-foreground">
                      $
                      {c.total.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Expense Table */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-medium text-foreground">
            Expense History
            {filteredExpenses.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {filteredExpenses.length}
              </span>
            )}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="rounded-md bg-muted py-1.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div className="relative">
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="appearance-none rounded-lg border border-border bg-muted px-3 py-1.5 pr-7 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">All time</option>
                {monthOptions.map((m) => (
                  <option key={m.val} value={m.val}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2 4l4 4 4-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
            <div className="relative" ref={categoryRef}>
              <button
                onClick={() => setCategoryDropdownOpen((p) => !p)}
                className="flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs text-foreground hover:bg-accent"
              >
                {filterCategory === "all" ? "All Categories" : filterCategory}
                <ChevronDown
                  className={`h-3 w-3 text-muted-foreground transition-transform ${categoryDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {categoryDropdownOpen && (
                <div className="absolute right-0 top-full z-50 mt-1 min-w-48 rounded-lg border border-border bg-card shadow-elevation max-h-56 overflow-y-auto">
                  <button
                    onClick={() => {
                      setFilterCategory("all");
                      setCategoryDropdownOpen(false);
                    }}
                    className={`flex w-full px-3 py-2.5 text-left text-xs transition-colors hover:bg-accent rounded-t-lg ${filterCategory === "all" ? "text-primary font-medium" : "text-foreground"}`}
                  >
                    All Categories
                  </button>
                  <div className="border-t border-border" />
                  {allCategories.map((cat, i) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setFilterCategory(cat);
                        setCategoryDropdownOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-accent ${i === allCategories.length - 1 ? "rounded-b-lg" : ""} ${filterCategory === cat ? "text-primary font-medium" : "text-foreground"}`}
                    >
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${getCategoryColor(cat)}`}
                      >
                        {cat}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <select
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="appearance-none rounded-lg border border-border bg-muted px-3 py-1.5 pr-7 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.bank_name} — {a.account_name}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2 4l4 4 4-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
            <button
              onClick={downloadCSV}
              disabled={filteredExpenses.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              onClick={downloadPDF}
              disabled={filteredExpenses.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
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
        ) : filteredExpenses.length === 0 ? (
          <div className="flex flex-col items-center py-12">
            <Receipt className="h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">
              No expenses found
            </p>
            <button
              onClick={() => setAddModal(true)}
              className="mt-3 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
            >
              Add Expense
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Date",
                    "Description",
                    "Category",
                    "Account",
                    "Amount",
                    "Deducted",
                    "Status",
                    "Recurring",
                    "Added By",
                    "",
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
                {filteredExpenses.map((e) => (
                  <tr
                    key={e.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(e.expense_date)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-medium text-foreground max-w-[160px] truncate">
                      {e.description || "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${getCategoryColor(e.category)}`}
                      >
                        {e.category}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                      {e.account
                        ? `${e.account.bank_name} — ${e.account.account_name}`
                        : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-semibold text-destructive whitespace-nowrap">
                      -{formatWithCurrency(e.amount, e.currency)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${e.deduct_from_balance ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                      >
                        {e.deduct_from_balance ? "Yes" : "No"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">
                      {e.deduct_from_balance && !e.is_recurring ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${e.is_processed ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-500"}`}
                        >
                          {e.is_processed ? "Done" : "Pending"}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          —
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      {e.is_recurring ? (
                        <span className="flex items-center gap-1 text-[10px] font-medium text-indigo-400">
                          <Repeat className="h-3 w-3" /> Monthly
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          —
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {e.added_by_name || "—"}
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => setDeleteConfirm(e.id)}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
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
                  <td className="py-2.5 pr-4 text-xs font-bold text-destructive">
                    -$
                    {totalFiltered.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td colSpan={5} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {addModal && (
        <Modal onClose={() => setAddModal(false)} title="Add Expense">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Account (optional)
              </label>
              <div className="relative">
                <select
                  value={form.account_id}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, account_id: e.target.value }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">No account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.bank_name} — {a.account_name} (
                      {formatWithCurrency(a.balance, a.currency)})
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path
                      d="M2 4l4 4 4-4"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Amount {selectedAccount ? `(${selectedAccount.currency})` : ""}
              </label>
              <input
                type="number"
                step="0.01"
                value={form.amount}
                onChange={(e) =>
                  setForm((p) => ({ ...p, amount: e.target.value }))
                }
                placeholder="e.g. 50.00"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {selectedAccount &&
                form.amount &&
                parseFloat(form.amount) > 0 && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Available:{" "}
                    {formatWithCurrency(
                      selectedAccount.balance,
                      selectedAccount.currency,
                    )}
                  </p>
                )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Category
              </label>
              <CategorySelector
                value={form.category}
                onChange={(val) => setForm((p) => ({ ...p, category: val }))}
                categories={categories}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Description (optional)
              </label>
              <input
                type="text"
                value={form.description}
                onChange={(e) =>
                  setForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="e.g. Netflix subscription"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Date
              </label>
              <input
                type="date"
                value={form.expense_date}
                onChange={(e) =>
                  setForm((p) => ({ ...p, expense_date: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Toggles */}
            <div className="rounded-lg border border-border bg-muted/40 divide-y divide-border overflow-hidden">
              {form.account_id && (
                <div className="px-4 py-3">
                  <Toggle
                    enabled={form.deduct_from_balance}
                    onToggle={() =>
                      setForm((p) => ({
                        ...p,
                        deduct_from_balance: !p.deduct_from_balance,
                      }))
                    }
                    label="Deduct from account"
                    sublabel="Subtracts amount from selected account balance"
                  />
                </div>
              )}
              <div className="px-4 py-3">
                <Toggle
                  enabled={form.is_recurring}
                  onToggle={() =>
                    setForm((p) => ({ ...p, is_recurring: !p.is_recurring }))
                  }
                  label="Recurring monthly"
                  sublabel="Auto-deducts on the same date every month"
                  color="indigo"
                />
              </div>
            </div>

            {/* Info boxes */}
            {form.deduct_from_balance &&
              form.account_id &&
              !form.is_recurring && (
                <div
                  className={`rounded-lg border px-3 py-2.5 ${expenseIsNowOrPast ? "border-primary/20 bg-primary/5" : "border-amber-500/20 bg-amber-500/5"}`}
                >
                  <p
                    className={`text-[11px] ${expenseIsNowOrPast ? "text-primary" : "text-amber-500"}`}
                  >
                    {expenseIsNowOrPast
                      ? "Balance will be deducted immediately when you save."
                      : `Balance will be deducted automatically on ${form.expense_date} via the scheduler.`}
                  </p>
                </div>
              )}
            {form.is_recurring && (
              <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2.5">
                <p className="text-[11px] text-indigo-400">
                  This expense will automatically repeat on day{" "}
                  {form.expense_date
                    ? new Date(form.expense_date).getUTCDate()
                    : "—"}{" "}
                  of every month via the scheduler.
                  {form.deduct_from_balance && form.account_id
                    ? " Balance will be deducted automatically each month."
                    : ""}
                </p>
              </div>
            )}

            <button
              onClick={handleAdd}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Expense"}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Expense">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete this expense?
          </p>
          <p className="mt-1 text-[11px] text-amber-500">
            Note: if balance was already deducted, it will NOT be refunded
            automatically.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setDeleteConfirm(null)}
              className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              Cancel
            </button>
            <button
              onClick={() => handleDelete(deleteConfirm)}
              className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-medium text-destructive-foreground hover:brightness-110"
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
