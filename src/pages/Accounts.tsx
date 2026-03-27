import { useState, useEffect, useCallback, useRef } from "react";
import {
  Plus,
  Wallet,
  Pencil,
  Trash2,
  X,
  ArrowLeftRight,
  ChevronRight,
  Send,
  History,
  ExternalLink,
  ChevronDown,
  Eye,
  EyeOff,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId, getFullName } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { EmptyState } from "@/components/EmptyState";
import { notify } from "@/lib/notifications";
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

const DEFAULT_BANKS = ["SLASH", "WIO", "RELAY", "MERCURY"];
const HIDE_ALL_KEY = "fintrack_hide_all_balances";
const HIDE_INDIVIDUAL_KEY = "fintrack_hide_individual_balances";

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

const HIDDEN = "••••••";

interface DetailItem {
  label: string;
  value: string;
  highlight?: boolean;
}

interface AccountHistoryEntry {
  id: string;
  type: "balance" | "transfer" | "send";
  date: string;
  description: string;
  amount: string;
  direction?: "in" | "out";
}

type HistoryFilter = "all" | "balance" | "transfer" | "send";

function BankSelector({
  value,
  onChange,
  banks,
}: {
  value: string;
  onChange: (val: string) => void;
  banks: string[];
}) {
  const [mode, setMode] = useState<"select" | "new">("select");
  const [newBankInput, setNewBankInput] = useState("");
  const allBanks = Array.from(new Set([...DEFAULT_BANKS, ...banks])).sort();

  useEffect(() => {
    if (value && !allBanks.includes(value)) {
      setMode("new");
      setNewBankInput(value);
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
          New bank
        </button>
      </div>
      {mode === "select" ? (
        <div className="relative">
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Select bank</option>
            {allBanks.map((b) => (
              <option key={b} value={b}>
                {b}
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
          value={newBankInput}
          onChange={(e) => {
            setNewBankInput(e.target.value);
            onChange(e.target.value);
          }}
          placeholder="e.g. Deutsche Bank"
          className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      )}
    </div>
  );
}

export default function Accounts() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<CheckingAccount[]>([]);
  const [banks, setBanks] = useState<string[]>([]);
  const [bankFilter, setBankFilter] = useState<string>("all");
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [editModal, setEditModal] = useState<CheckingAccount | null>(null);
  const [addModal, setAddModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [transferModal, setTransferModal] = useState(false);
  const [sendModal, setSendModal] = useState(false);
  const [detailModal, setDetailModal] = useState<CheckingAccount | null>(null);
  const [historyModal, setHistoryModal] = useState<CheckingAccount | null>(
    null,
  );
  const [historyEntries, setHistoryEntries] = useState<AccountHistoryEntry[]>(
    [],
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [newBalance, setNewBalance] = useState("");
  const [newAccountName, setNewAccountName] = useState("");
  const [newBankName, setNewBankName] = useState("");
  const [balanceNote, setBalanceNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
  });

  // Hide balance state
  const [hideAll, setHideAll] = useState<boolean>(() => {
    return localStorage.getItem(HIDE_ALL_KEY) === "true";
  });
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(HIDE_INDIVIDUAL_KEY);
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  const toggleHideAll = () => {
    const next = !hideAll;
    setHideAll(next);
    localStorage.setItem(HIDE_ALL_KEY, String(next));
  };

  const toggleHideOne = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem(HIDE_INDIVIDUAL_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const isHidden = (id: string) => hideAll || hiddenIds.has(id);

  const [newAccount, setNewAccount] = useState({
    bank_name: "",
    account_name: "",
    balance: "",
    currency: "EUR",
    account_type: "checking",
    notes: "",
  });
  const [transfer, setTransfer] = useState({
    from_account_id: "",
    to_account_id: "",
    amount: "",
    note: "",
  });
  const [send, setSend] = useState({
    from_account_id: "",
    recipient_bank: "",
    recipient_name: "",
    amount: "",
    note: "",
    status: "pending",
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchBanks = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("bank_names")
      .select("name")
      .eq("workspace_id", workspaceId)
      .order("name", { ascending: true });
    setBanks((data || []).map((b: { name: string }) => b.name));
  }, [workspaceId]);

  const saveNewBank = useCallback(
    async (bankName: string) => {
      if (!workspaceId || !bankName.trim()) return;
      const allKnown = Array.from(new Set([...DEFAULT_BANKS, ...banks]));
      if (allKnown.includes(bankName.trim())) return;
      await supabase
        .from("bank_names")
        .upsert(
          { workspace_id: workspaceId, name: bankName.trim() },
          { onConflict: "workspace_id,name" },
        )
        .select();
      fetchBanks();
    },
    [workspaceId, banks, fetchBanks],
  );

  const fetchAccounts = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("checking_accounts")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("bank_name", { ascending: true });
    if (error) toast.error("Failed to load accounts: " + error.message);
    else setAccounts(data || []);
    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchAccounts();
      fetchBanks();
    }, [fetchAccounts, fetchBanks]),
  );
  useEffect(() => {
    fetchAccounts();
    fetchBanks();
    fetchExchangeRates().then(setRates);
  }, [fetchAccounts, fetchBanks]);

  const fetchAccountHistory = useCallback(async (acc: CheckingAccount) => {
    setHistoryLoading(true);
    setHistoryEntries([]);
    const entries: AccountHistoryEntry[] = [];
    const [balanceRes, transferRes, sendRes] = await Promise.all([
      supabase
        .from("checking_history")
        .select("*")
        .eq("account_id", acc.id)
        .order("recorded_at", { ascending: false })
        .limit(10),
      supabase
        .from("account_transfers")
        .select(
          "*, from:from_account_id(account_name), to:to_account_id(account_name)",
        )
        .or(`from_account_id.eq.${acc.id},to_account_id.eq.${acc.id}`)
        .order("transferred_at", { ascending: false })
        .limit(10),
      supabase
        .from("account_sends")
        .select("*")
        .eq("from_account_id", acc.id)
        .order("sent_at", { ascending: false })
        .limit(10),
    ]);
    if (!balanceRes.error) {
      (balanceRes.data || []).forEach(
        (h: {
          id: string;
          old_balance: number;
          new_balance: number;
          change_reason: string | null;
          recorded_at: string;
          updated_by_name?: string;
        }) => {
          const change = h.new_balance - h.old_balance;
          entries.push({
            id: h.id,
            type: "balance",
            date: h.recorded_at,
            description: `Balance ${change >= 0 ? "increased" : "decreased"}${h.updated_by_name ? ` by ${h.updated_by_name}` : ""} — ${h.change_reason || "Manual update"}`,
            amount: `${change >= 0 ? "+" : ""}${formatWithCurrency(Math.abs(change), acc.currency || "USD")}`,
            direction: change >= 0 ? "in" : "out",
          });
        },
      );
    }
    if (!transferRes.error) {
      (transferRes.data || []).forEach(
        (t: {
          id: string;
          from_account_id: string;
          amount: number;
          converted_amount: number;
          from_currency: string;
          to_currency: string;
          transferred_at: string;
          from: { account_name: string } | null;
          to: { account_name: string } | null;
        }) => {
          const isFrom = t.from_account_id === acc.id;
          entries.push({
            id: t.id,
            type: "transfer",
            date: t.transferred_at,
            description: isFrom
              ? `Transferred to ${t.to?.account_name || "account"}`
              : `Received from ${t.from?.account_name || "account"}`,
            amount: isFrom
              ? `-${formatWithCurrency(t.amount, t.from_currency)}`
              : `+${formatWithCurrency(t.converted_amount || t.amount, t.to_currency)}`,
            direction: isFrom ? "out" : "in",
          });
        },
      );
    }
    if (!sendRes.error) {
      (sendRes.data || []).forEach(
        (s: {
          id: string;
          amount: number;
          currency: string;
          recipient_name: string;
          recipient_bank: string;
          status: string;
          sent_at: string;
        }) => {
          entries.push({
            id: s.id,
            type: "send",
            date: s.sent_at,
            description: `Sent to ${s.recipient_name} — ${s.recipient_bank} (${s.status})`,
            amount: `-${formatWithCurrency(s.amount, s.currency)}`,
            direction: "out",
          });
        },
      );
    }
    entries.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    setHistoryEntries(entries);
    setHistoryLoading(false);
  }, []);

  const uniqueBanks = Array.from(
    new Set(accounts.map((a) => a.bank_name)),
  ).sort();
  const filteredAccounts =
    bankFilter === "all"
      ? accounts
      : accounts.filter((a) => a.bank_name === bankFilter);
  const totalInUSD = accounts.reduce(
    (sum, acc) => sum + acc.balance / (rates[acc.currency || "USD"] || 1),
    0,
  );
  const filteredTotal = filteredAccounts.reduce(
    (sum, acc) => sum + acc.balance / (rates[acc.currency || "USD"] || 1),
    0,
  );

  const handleAddAccount = async () => {
    if (!userId || !workspaceId) {
      toast.error("No user ID");
      return;
    }
    if (!newAccount.bank_name || !newAccount.account_name) {
      toast.error("Please fill in bank name and account name");
      return;
    }
    setSaving(true);
    await saveNewBank(newAccount.bank_name);
    const { error } = await supabase
      .from("checking_accounts")
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        bank_name: newAccount.bank_name,
        account_name: newAccount.account_name,
        balance: parseFloat(newAccount.balance) || 0,
        currency: newAccount.currency || "EUR",
        account_type: newAccount.account_type || "checking",
        notes: newAccount.notes || null,
      });
    if (error) toast.error("Failed to add account: " + error.message);
    else {
      toast.success("Account added successfully");
      notify.checkingAdded(
        newAccount.bank_name,
        newAccount.account_name,
        parseFloat(newAccount.balance) || 0,
      );
      setAddModal(false);
      setNewAccount({
        bank_name: "",
        account_name: "",
        balance: "",
        currency: "EUR",
        account_type: "checking",
        notes: "",
      });
      fetchAccounts();
      fetchBanks();
    }
    setSaving(false);
  };

  const handleEditAccount = async () => {
    if (!editModal) return;
    setSaving(true);
    const newBal = parseFloat(newBalance);
    const oldBal = editModal.balance;
    const balanceChanged = newBalance !== "" && newBal !== oldBal;
    const nameChanged =
      newAccountName !== editModal.account_name ||
      newBankName !== editModal.bank_name;
    const updates: Record<string, string | number> = {};
    if (newAccountName.trim()) updates.account_name = newAccountName.trim();
    if (newBankName.trim()) updates.bank_name = newBankName.trim();
    if (newBalance !== "") updates.balance = newBal;
    const { error } = await supabase
      .from("checking_accounts")
      .update(updates)
      .eq("id", editModal.id)
      .eq("workspace_id", workspaceId);
    if (error) {
      toast.error("Failed to update account: " + error.message);
      setSaving(false);
      return;
    }
    if (newBankName.trim()) await saveNewBank(newBankName.trim());
    if (balanceChanged) {
      await supabase
        .from("checking_history")
        .insert({
          account_id: editModal.id,
          user_id: userId,
          old_balance: oldBal,
          new_balance: newBal,
          change_reason: balanceNote || "Manual update",
          updated_by_name: getFullName(),
          recorded_at: new Date().toISOString(),
        });
      notify.checkingUpdated(
        newAccountName || editModal.account_name,
        oldBal,
        newBal,
      );
    }
    if (nameChanged || balanceChanged) toast.success("Account updated");
    fetchAccounts();
    fetchBanks();
    setSaving(false);
    setEditModal(null);
    setNewBalance("");
    setNewAccountName("");
    setNewBankName("");
    setBalanceNote("");
  };

  const handleDelete = async (id: string) => {
    const account = accounts.find((a) => a.id === id);
    const { error } = await supabase
      .from("checking_accounts")
      .update({ is_active: false })
      .eq("id", id)
      .eq("workspace_id", workspaceId);
    if (error) toast.error("Failed to delete account: " + error.message);
    else {
      toast.success("Account deleted");
      notify.checkingDeleted(
        account?.account_name || "Account",
        account?.bank_name || "",
      );
      fetchAccounts();
    }
    setDeleteConfirm(null);
  };

  const handleTransfer = async () => {
    if (!userId || !workspaceId) return;
    if (!transfer.from_account_id || !transfer.to_account_id) {
      toast.error("Please select both accounts");
      return;
    }
    if (transfer.from_account_id === transfer.to_account_id) {
      toast.error("Cannot transfer to the same account");
      return;
    }
    const amount = parseFloat(transfer.amount);
    if (!amount || amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    const fromAccount = accounts.find((a) => a.id === transfer.from_account_id);
    const toAccount = accounts.find((a) => a.id === transfer.to_account_id);
    if (!fromAccount || !toAccount) return;
    if (fromAccount.balance < amount) {
      toast.error(
        `Insufficient balance. Available: ${formatWithCurrency(fromAccount.balance, fromAccount.currency || "USD")}`,
      );
      return;
    }
    setSaving(true);
    let convertedAmount = amount;
    let exchangeRate = 1;
    if (fromAccount.currency !== toAccount.currency) {
      const fromRate = rates[fromAccount.currency || "USD"] || 1;
      const toRate = rates[toAccount.currency || "USD"] || 1;
      exchangeRate = toRate / fromRate;
      convertedAmount = parseFloat((amount * exchangeRate).toFixed(2));
    }
    const newFromBalance = parseFloat(
      (fromAccount.balance - amount).toFixed(2),
    );
    const newToBalance = parseFloat(
      (toAccount.balance + convertedAmount).toFixed(2),
    );
    const { error: fromError } = await supabase
      .from("checking_accounts")
      .update({ balance: newFromBalance })
      .eq("id", fromAccount.id)
      .eq("workspace_id", workspaceId);
    if (fromError) {
      toast.error("Transfer failed: " + fromError.message);
      setSaving(false);
      return;
    }
    const { error: toError } = await supabase
      .from("checking_accounts")
      .update({ balance: newToBalance })
      .eq("id", toAccount.id)
      .eq("workspace_id", workspaceId);
    if (toError) {
      toast.error("Transfer failed: " + toError.message);
      setSaving(false);
      return;
    }
    await supabase.from("checking_history").insert([
      {
        account_id: fromAccount.id,
        user_id: userId,
        old_balance: fromAccount.balance,
        new_balance: newFromBalance,
        change_reason: `Transfer to ${toAccount.account_name} — ${toAccount.bank_name}`,
        updated_by_name: getFullName(),
        recorded_at: new Date().toISOString(),
      },
      {
        account_id: toAccount.id,
        user_id: userId,
        old_balance: toAccount.balance,
        new_balance: newToBalance,
        change_reason: `Transfer from ${fromAccount.account_name} — ${fromAccount.bank_name}`,
        updated_by_name: getFullName(),
        recorded_at: new Date().toISOString(),
      },
    ]);
    await supabase
      .from("account_transfers")
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount,
        from_currency: fromAccount.currency || "USD",
        to_currency: toAccount.currency || "USD",
        exchange_rate: exchangeRate,
        converted_amount: convertedAmount,
        note: transfer.note || null,
        transferred_at: new Date().toISOString(),
      });
    await supabase
      .from("notifications")
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        title: "Money Transferred",
        message: `${formatWithCurrency(amount, fromAccount.currency || "USD")} transferred from ${fromAccount.account_name} to ${toAccount.account_name}.`,
        type: "success",
        is_read: false,
      });
    toast.success(
      `Transferred ${formatWithCurrency(amount, fromAccount.currency || "USD")} to ${toAccount.account_name}`,
    );
    setTransferModal(false);
    setTransfer({
      from_account_id: "",
      to_account_id: "",
      amount: "",
      note: "",
    });
    await fetchAccounts();
    setSaving(false);
  };

  const handleSend = async () => {
    if (!userId || !workspaceId) return;
    if (!send.from_account_id) {
      toast.error("Please select a source account");
      return;
    }
    if (!send.recipient_bank) {
      toast.error("Please enter recipient bank");
      return;
    }
    if (!send.recipient_name) {
      toast.error("Please enter recipient name");
      return;
    }
    const amount = parseFloat(send.amount);
    if (!amount || amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    const fromAccount = accounts.find((a) => a.id === send.from_account_id);
    if (!fromAccount) return;
    if (fromAccount.balance < amount) {
      toast.error(
        `Insufficient balance. Available: ${formatWithCurrency(fromAccount.balance, fromAccount.currency || "USD")}`,
      );
      return;
    }
    setSaving(true);
    const updatedBalance = parseFloat(
      (fromAccount.balance - amount).toFixed(2),
    );
    const { error: balanceError } = await supabase
      .from("checking_accounts")
      .update({ balance: updatedBalance })
      .eq("id", fromAccount.id)
      .eq("workspace_id", workspaceId);
    if (balanceError) {
      toast.error("Failed to deduct balance: " + balanceError.message);
      setSaving(false);
      return;
    }
    await supabase
      .from("checking_history")
      .insert({
        account_id: fromAccount.id,
        user_id: userId,
        old_balance: fromAccount.balance,
        new_balance: updatedBalance,
        change_reason: `Send Money — ${send.recipient_name} at ${send.recipient_bank}`,
        updated_by_name: getFullName(),
        recorded_at: new Date().toISOString(),
      });
    await supabase
      .from("account_sends")
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        from_account_id: fromAccount.id,
        recipient_bank: send.recipient_bank,
        recipient_name: send.recipient_name,
        amount,
        currency: fromAccount.currency || "USD",
        note: send.note || null,
        status: send.status,
        sent_at: new Date().toISOString(),
      });
    await supabase
      .from("notifications")
      .insert({
        user_id: userId,
        workspace_id: workspaceId,
        title: "Money Sent",
        message: `${formatWithCurrency(amount, fromAccount.currency || "USD")} sent to ${send.recipient_name} at ${send.recipient_bank} from ${fromAccount.account_name}. Status: ${send.status}.`,
        type: "info",
        is_read: false,
      });
    toast.success(
      `${formatWithCurrency(amount, fromAccount.currency || "USD")} sent to ${send.recipient_name}`,
    );
    setSendModal(false);
    setSend({
      from_account_id: "",
      recipient_bank: "",
      recipient_name: "",
      amount: "",
      note: "",
      status: "pending",
    });
    await fetchAccounts();
    setSaving(false);
  };

  const fromAcc = accounts.find((a) => a.id === transfer.from_account_id);
  const toAcc = accounts.find((a) => a.id === transfer.to_account_id);
  const transferAmount = parseFloat(transfer.amount) || 0;
  let convertedPreview = transferAmount;
  if (
    fromAcc &&
    toAcc &&
    fromAcc.currency !== toAcc.currency &&
    transferAmount > 0
  ) {
    const fromRate = rates[fromAcc.currency || "USD"] || 1;
    const toRate = rates[toAcc.currency || "USD"] || 1;
    convertedPreview = parseFloat(
      (transferAmount * (toRate / fromRate)).toFixed(2),
    );
  }
  const sendFromAcc = accounts.find((a) => a.id === send.from_account_id);
  const sendAmount = parseFloat(send.amount) || 0;
  const filteredHistory = historyEntries
    .filter((e) => historyFilter === "all" || e.type === historyFilter)
    .slice(0, 4);
  const typeLabel: Record<HistoryFilter, string> = {
    all: "All",
    balance: "Balance",
    transfer: "Transfers",
    send: "Sends",
  };
  const typeBadge: Record<string, string> = {
    balance: "bg-indigo-500/10 text-indigo-400",
    transfer: "bg-amber-500/10 text-amber-500",
    send: "bg-primary/10 text-primary",
  };
  const allBanksForSelector = Array.from(
    new Set([...DEFAULT_BANKS, ...banks]),
  ).sort();
  const selectedBankLabel = bankFilter === "all" ? "All Banks" : bankFilter;
  const displayTotal = bankFilter === "all" ? totalInUSD : filteredTotal;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Checking Accounts
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Total:{" "}
            <span className="text-lg font-semibold text-primary">
              {hideAll
                ? HIDDEN
                : `$${displayTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`}
            </span>
            {bankFilter !== "all" && (
              <span className="ml-1 text-muted-foreground">({bankFilter})</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Hide all button */}
          <button
            onClick={toggleHideAll}
            title={hideAll ? "Show all balances" : "Hide all balances"}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${hideAll ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"}`}
          >
            {hideAll ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Bank Filter Dropdown */}
          {uniqueBanks.length > 0 && (
            <div className="relative" ref={filterRef}>
              <button
                onClick={() => setFilterDropdownOpen((p) => !p)}
                className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                {selectedBankLabel}
                {bankFilter !== "all" && (
                  <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                    {filteredAccounts.length}
                  </span>
                )}
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${filterDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>
              {filterDropdownOpen && (
                <div className="absolute right-0 top-full z-50 mt-1 min-w-44 rounded-lg border border-border bg-card shadow-elevation">
                  <button
                    onClick={() => {
                      setBankFilter("all");
                      setFilterDropdownOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium transition-colors hover:bg-accent rounded-t-lg ${bankFilter === "all" ? "text-primary" : "text-foreground"}`}
                  >
                    <span>All Banks</span>
                    <span className="text-muted-foreground">
                      {accounts.length}
                    </span>
                  </button>
                  <div className="border-t border-border" />
                  {uniqueBanks.map((bank, i) => (
                    <button
                      key={bank}
                      onClick={() => {
                        setBankFilter(bank);
                        setFilterDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs transition-colors hover:bg-accent ${i === uniqueBanks.length - 1 ? "rounded-b-lg" : ""} ${bankFilter === bank ? "text-primary font-medium" : "text-foreground"}`}
                    >
                      <span>{bank}</span>
                      <span className="text-muted-foreground">
                        {accounts.filter((a) => a.bank_name === bank).length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button
            onClick={() => setSendModal(true)}
            disabled={accounts.length === 0}
            className="flex items-center gap-2 rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition-all hover:bg-accent disabled:opacity-40"
          >
            <Send className="h-4 w-4" /> Send
          </button>
          <button
            onClick={() => setTransferModal(true)}
            disabled={accounts.length < 2}
            className="flex items-center gap-2 rounded-lg bg-muted px-4 py-2 text-sm font-medium text-foreground transition-all hover:bg-accent disabled:opacity-40"
          >
            <ArrowLeftRight className="h-4 w-4" /> Transfer
          </button>
          <button
            onClick={() => setAddModal(true)}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> Add Account
          </button>
        </div>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : filteredAccounts.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No checking accounts yet"
          description="Add your first one to start tracking"
          action={
            <button
              onClick={() => setAddModal(true)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Add Account
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredAccounts.map((acc) => (
            <AccountCard
              key={acc.id}
              acc={acc}
              rates={rates}
              hidden={isHidden(acc.id)}
              onToggleHide={() => toggleHideOne(acc.id)}
              onEdit={() => {
                setEditModal(acc);
                setNewBalance(acc.balance.toString());
                setNewAccountName(acc.account_name);
                setNewBankName(acc.bank_name);
              }}
              onHistory={() => {
                setHistoryModal(acc);
                setHistoryFilter("all");
                fetchAccountHistory(acc);
              }}
              onSend={() => {
                setSend((p) => ({ ...p, from_account_id: acc.id }));
                setSendModal(true);
              }}
              onDelete={() => setDeleteConfirm(acc.id)}
              onDetail={() => setDetailModal(acc)}
            />
          ))}
        </div>
      )}

      {/* History Modal */}
      {historyModal && (
        <Modal
          onClose={() => setHistoryModal(null)}
          title={`${historyModal.account_name} — History`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex gap-1 rounded-lg bg-muted p-1">
                {(
                  ["all", "balance", "transfer", "send"] as HistoryFilter[]
                ).map((f) => (
                  <button
                    key={f}
                    onClick={() => setHistoryFilter(f)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${historyFilter === f ? "bg-card text-foreground shadow-stroke" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {typeLabel[f]}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  setHistoryModal(null);
                  navigate(`/accounts/history?account=${historyModal.id}`);
                }}
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                View all <ExternalLink className="h-3 w-3" />
              </button>
            </div>
            {historyLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-12 animate-pulse rounded-lg bg-muted"
                  />
                ))}
              </div>
            ) : filteredHistory.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No {historyFilter === "all" ? "" : historyFilter} history yet
              </p>
            ) : (
              <div className="space-y-2">
                {filteredHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start gap-3 rounded-lg bg-muted/40 px-3 py-2.5"
                  >
                    <span
                      className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium capitalize shrink-0 ${typeBadge[entry.type]}`}
                    >
                      {entry.type}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-foreground truncate">
                        {entry.description}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(entry.date)}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${entry.direction === "in" ? "text-primary" : "text-destructive"}`}
                    >
                      {entry.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <button
              onClick={() => {
                setHistoryModal(null);
                navigate(`/accounts/history?account=${historyModal.id}`);
              }}
              className="w-full rounded-lg bg-muted py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent flex items-center justify-center gap-2"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View Full History
            </button>
          </div>
        </Modal>
      )}

      {/* Detail Modal */}
      {detailModal && (
        <Modal onClose={() => setDetailModal(null)} title="Account Details">
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Bank
                  </p>
                  <p className="mt-0.5 text-lg font-semibold text-foreground">
                    {detailModal.bank_name}
                  </p>
                </div>
                <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-400">
                  {detailModal.account_type || "checking"}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { label: "Account Name", value: detailModal.account_name },
                  { label: "Currency", value: detailModal.currency || "USD" },
                  {
                    label: "Current Balance",
                    value: isHidden(detailModal.id)
                      ? HIDDEN
                      : formatWithCurrency(
                          detailModal.balance,
                          detailModal.currency || "USD",
                        ),
                    highlight: true,
                  },
                  {
                    label: "In USD",
                    value: isHidden(detailModal.id)
                      ? HIDDEN
                      : `$${(detailModal.balance / (rates[detailModal.currency || "USD"] || 1)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  },
                  {
                    label: "Created",
                    value: formatDate(detailModal.created_at),
                  },
                  {
                    label: "Last Updated",
                    value: detailModal.updated_at
                      ? formatDate(detailModal.updated_at)
                      : "—",
                  },
                ] as DetailItem[]
              ).map((item) => (
                <div
                  key={item.label}
                  className={`rounded-lg border border-border px-3 py-2.5 ${item.highlight ? "bg-primary/5 border-primary/30" : "bg-muted/40"}`}
                >
                  <p className="text-[11px] text-muted-foreground">
                    {item.label}
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-semibold ${item.highlight ? "text-primary" : "text-foreground"}`}
                  >
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
            {detailModal.notes && (
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">Notes</p>
                <p className="mt-0.5 text-sm text-foreground">
                  {detailModal.notes}
                </p>
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => {
                  setDetailModal(null);
                  setEditModal(detailModal);
                  setNewBalance(detailModal.balance.toString());
                  setNewAccountName(detailModal.account_name);
                  setNewBankName(detailModal.bank_name);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-muted py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                onClick={() => {
                  setDetailModal(null);
                  setTransfer((p) => ({
                    ...p,
                    from_account_id: detailModal.id,
                  }));
                  setTransferModal(true);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-muted py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer
              </button>
              <button
                onClick={() => {
                  setDetailModal(null);
                  setSend((p) => ({ ...p, from_account_id: detailModal.id }));
                  setSendModal(true);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-muted py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Send className="h-3.5 w-3.5" /> Send
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Send Modal */}
      {sendModal && (
        <Modal onClose={() => setSendModal(false)} title="Send Money">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                From Account
              </label>
              <div className="relative">
                <select
                  value={send.from_account_id}
                  onChange={(e) =>
                    setSend((p) => ({ ...p, from_account_id: e.target.value }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">Select account</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bank_name} — {acc.account_name} (
                      {formatWithCurrency(acc.balance, acc.currency || "USD")})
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
              {sendFromAcc && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Available:{" "}
                  {formatWithCurrency(
                    sendFromAcc.balance,
                    sendFromAcc.currency || "USD",
                  )}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Recipient Bank
              </label>
              <input
                value={send.recipient_bank}
                onChange={(e) =>
                  setSend((p) => ({ ...p, recipient_bank: e.target.value }))
                }
                placeholder="e.g. HSBC, Barclays"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Recipient Name
              </label>
              <input
                value={send.recipient_name}
                onChange={(e) =>
                  setSend((p) => ({ ...p, recipient_name: e.target.value }))
                }
                placeholder="e.g. John Smith"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Amount {sendFromAcc ? `(${sendFromAcc.currency || "USD"})` : ""}
              </label>
              <input
                type="number"
                step="0.01"
                value={send.amount}
                onChange={(e) =>
                  setSend((p) => ({ ...p, amount: e.target.value }))
                }
                placeholder="e.g. 500.00"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            {sendFromAcc && sendAmount > 0 && (
              <div
                className={`rounded-lg border px-3 py-2.5 ${sendAmount > sendFromAcc.balance ? "border-destructive/30 bg-destructive/10" : "border-primary/30 bg-primary/5"}`}
              >
                {sendAmount > sendFromAcc.balance ? (
                  <p className="text-xs text-destructive">
                    Insufficient balance. Available:{" "}
                    {formatWithCurrency(
                      sendFromAcc.balance,
                      sendFromAcc.currency || "USD",
                    )}
                  </p>
                ) : (
                  <>
                    <p className="text-[11px] text-muted-foreground">
                      Balance after send
                    </p>
                    <p className="text-sm font-semibold text-foreground">
                      {formatWithCurrency(
                        sendFromAcc.balance - sendAmount,
                        sendFromAcc.currency || "USD",
                      )}
                    </p>
                  </>
                )}
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Note (optional)
              </label>
              <input
                value={send.note}
                onChange={(e) =>
                  setSend((p) => ({ ...p, note: e.target.value }))
                }
                placeholder="e.g. Invoice #123"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Status
              </label>
              <div className="flex gap-2">
                {["pending", "sent", "declined"].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSend((p) => ({ ...p, status: s }))}
                    className={`flex-1 rounded-lg border py-2 text-xs font-medium capitalize transition-colors ${send.status === s ? (s === "sent" ? "border-primary bg-primary/10 text-primary" : s === "declined" ? "border-destructive bg-destructive/10 text-destructive" : "border-amber-500 bg-amber-500/10 text-amber-500") : "border-border bg-muted text-muted-foreground hover:bg-accent"}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={handleSend}
              disabled={
                saving ||
                !send.from_account_id ||
                !send.recipient_bank ||
                !send.recipient_name ||
                !send.amount ||
                (sendFromAcc ? sendAmount > sendFromAcc.balance : false)
              }
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Sending…" : "Confirm Send"}
            </button>
          </div>
        </Modal>
      )}

      {/* Transfer Modal */}
      {transferModal && (
        <Modal onClose={() => setTransferModal(false)} title="Transfer Money">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                From Account
              </label>
              <div className="relative">
                <select
                  value={transfer.from_account_id}
                  onChange={(e) =>
                    setTransfer((p) => ({
                      ...p,
                      from_account_id: e.target.value,
                    }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">Select source account</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bank_name} — {acc.account_name} (
                      {formatWithCurrency(acc.balance, acc.currency || "USD")})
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
              {fromAcc && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Available:{" "}
                  {formatWithCurrency(
                    fromAcc.balance,
                    fromAcc.currency || "USD",
                  )}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                To Account
              </label>
              <div className="relative">
                <select
                  value={transfer.to_account_id}
                  onChange={(e) =>
                    setTransfer((p) => ({
                      ...p,
                      to_account_id: e.target.value,
                    }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">Select destination account</option>
                  {accounts
                    .filter((a) => a.id !== transfer.from_account_id)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.bank_name} — {acc.account_name} (
                        {formatWithCurrency(acc.balance, acc.currency || "USD")}
                        )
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
                Amount {fromAcc ? `(${fromAcc.currency || "USD"})` : ""}
              </label>
              <input
                type="number"
                step="0.01"
                value={transfer.amount}
                onChange={(e) =>
                  setTransfer((p) => ({ ...p, amount: e.target.value }))
                }
                placeholder="e.g. 500.00"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            {fromAcc &&
              toAcc &&
              fromAcc.currency !== toAcc.currency &&
              transferAmount > 0 && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Currency conversion
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {formatWithCurrency(
                      transferAmount,
                      fromAcc.currency || "USD",
                    )}{" "}
                    {"->"}{" "}
                    {formatWithCurrency(
                      convertedPreview,
                      toAcc.currency || "USD",
                    )}
                  </p>
                </div>
              )}
            {fromAcc && transferAmount > fromAcc.balance && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5">
                <p className="text-xs text-destructive">
                  Insufficient balance. Available:{" "}
                  {formatWithCurrency(
                    fromAcc.balance,
                    fromAcc.currency || "USD",
                  )}
                </p>
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Note (optional)
              </label>
              <input
                value={transfer.note}
                onChange={(e) =>
                  setTransfer((p) => ({ ...p, note: e.target.value }))
                }
                placeholder="e.g. Rent payment"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleTransfer}
              disabled={
                saving ||
                !transfer.from_account_id ||
                !transfer.to_account_id ||
                !transfer.amount ||
                (fromAcc ? transferAmount > fromAcc.balance : false)
              }
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Transferring…" : "Confirm Transfer"}
            </button>
          </div>
        </Modal>
      )}

      {/* Edit Modal */}
      {editModal && (
        <Modal
          onClose={() => {
            setEditModal(null);
            setNewBalance("");
            setNewAccountName("");
            setNewBankName("");
            setBalanceNote("");
          }}
          title="Edit Account"
        >
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5">
              <p className="text-[11px] text-muted-foreground">
                Current balance
              </p>
              <p className="text-sm font-semibold text-foreground">
                {formatWithCurrency(
                  editModal.balance,
                  editModal.currency || "USD",
                )}
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Bank Name
              </label>
              <BankSelector
                value={newBankName}
                onChange={setNewBankName}
                banks={allBanksForSelector}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Account Name
              </label>
              <input
                type="text"
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                placeholder="e.g. Main Account"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                New Balance (optional)
              </label>
              <input
                type="number"
                step="0.01"
                value={newBalance}
                onChange={(e) => setNewBalance(e.target.value)}
                placeholder="Leave empty to keep current"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Note for balance change (optional)
              </label>
              <input
                value={balanceNote}
                onChange={(e) => setBalanceNote(e.target.value)}
                placeholder="e.g. Monthly deposit"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleEditAccount}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </Modal>
      )}

      {/* Add Modal */}
      {addModal && (
        <Modal onClose={() => setAddModal(false)} title="Add Checking Account">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Bank Name
              </label>
              <BankSelector
                value={newAccount.bank_name}
                onChange={(val) =>
                  setNewAccount((p) => ({ ...p, bank_name: val }))
                }
                banks={allBanksForSelector}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Account Name
              </label>
              <input
                type="text"
                value={newAccount.account_name}
                placeholder="e.g. Main Account"
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, account_name: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Current Balance
              </label>
              <input
                type="number"
                value={newAccount.balance}
                placeholder="e.g. 5000.00"
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, balance: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Account Type
              </label>
              <div className="relative">
                <select
                  value={newAccount.account_type}
                  onChange={(e) =>
                    setNewAccount((p) => ({
                      ...p,
                      account_type: e.target.value,
                    }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="checking">Checking</option>
                  <option value="current">Current</option>
                  <option value="business">Business</option>
                  <option value="joint">Joint</option>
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
                Currency
              </label>
              <div className="relative">
                <select
                  value={newAccount.currency}
                  onChange={(e) =>
                    setNewAccount((p) => ({ ...p, currency: e.target.value }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="EUR">EUR — Euro</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="GBP">GBP — British Pound</option>
                  <option value="CHF">CHF — Swiss Franc</option>
                  <option value="AED">AED — UAE Dirham</option>
                  <option value="SAR">SAR — Saudi Riyal</option>
                  <option value="JPY">JPY — Japanese Yen</option>
                  <option value="CAD">CAD — Canadian Dollar</option>
                  <option value="AUD">AUD — Australian Dollar</option>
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
                Notes (optional)
              </label>
              <input
                value={newAccount.notes}
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, notes: e.target.value }))
                }
                placeholder="Optional notes"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleAddAccount}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Account"}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Account">
          <p className="text-sm text-muted-foreground">
            Are you sure? This action cannot be undone.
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
              className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-medium text-destructive-foreground transition-all hover:brightness-110"
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function AccountCard({
  acc,
  rates,
  hidden,
  onToggleHide,
  onEdit,
  onHistory,
  onSend,
  onDelete,
  onDetail,
}: {
  acc: CheckingAccount;
  rates: Record<string, number>;
  hidden: boolean;
  onToggleHide: () => void;
  onEdit: () => void;
  onHistory: () => void;
  onSend: () => void;
  onDelete: () => void;
  onDetail: () => void;
}) {
  const HIDDEN = "••••••";
  return (
    <div className="rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation">
      <div className="flex w-full items-start justify-between">
        <button onClick={onDetail} className="flex-1 text-left">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {acc.bank_name}
          </p>
          <p className="mt-0.5 text-sm text-foreground">{acc.account_name}</p>
        </button>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {acc.currency || "USD"}
          </span>
          <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-400">
            {acc.account_type || "checking"}
          </span>
          <button
            onClick={onToggleHide}
            className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${hidden ? "text-primary hover:bg-primary/10" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
          >
            {hidden ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            onClick={onDetail}
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
        {hidden ? (
          <span className="text-muted-foreground tracking-widest">••••••</span>
        ) : (
          formatWithCurrency(acc.balance, acc.currency || "USD")
        )}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {hidden
          ? "Balance hidden"
          : `≈ $${(acc.balance / (rates[acc.currency || "USD"] || 1)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`}
      </p>
      <div className="mt-3 flex items-end gap-[2px] h-6">
        {[40, 42, 41, 44, 43, 45, 44, 46, 45, 47].map((v, i) => (
          <div
            key={i}
            className="flex-1 rounded-sm bg-indigo-500/20"
            style={{ height: `${(v / 47) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-2 space-y-0.5">
        <p className="text-[11px] text-muted-foreground">
          Created:{" "}
          <span className="text-foreground">{formatDate(acc.created_at)}</span>
        </p>
        {acc.updated_at && acc.updated_at !== acc.created_at && (
          <p className="text-[11px] text-muted-foreground">
            Last updated:{" "}
            <span className="text-primary">{formatDate(acc.updated_at)}</span>
          </p>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button
          onClick={onEdit}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-muted py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
        >
          <Pencil className="h-3 w-3" /> Edit
        </button>
        <button
          onClick={onHistory}
          className="flex items-center justify-center rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <History className="h-3 w-3" />
        </button>
        <button
          onClick={onSend}
          className="flex items-center justify-center rounded-md bg-muted px-3 py-2 text-xs text-indigo-400 transition-colors hover:bg-indigo-500/10"
        >
          <Send className="h-3 w-3" />
        </button>
        <button
          onClick={onDelete}
          className="flex items-center justify-center rounded-md bg-muted px-3 py-2 text-xs text-destructive transition-colors hover:bg-destructive/10"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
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
