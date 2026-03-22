import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Landmark,
  Pencil,
  Trash2,
  X,
  Lock,
  Unlock,
  Calendar,
  ArrowDownLeft,
  TrendingUp,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { SkeletonCard } from "@/components/SkeletonCard";
import { EmptyState } from "@/components/EmptyState";
import { notify } from "@/lib/notifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { SavingsAccount } from "@/types/database";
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

const LOCK_PERIODS = [
  { value: "flexible", label: "Flexible — no lock", months: 0 },
  { value: "1month", label: "1 Month", months: 1 },
  { value: "3months", label: "3 Months", months: 3 },
  { value: "6months", label: "6 Months", months: 6 },
  { value: "1year", label: "1 Year", months: 12 },
];

const PERIOD_MONTHS: Record<string, number> = {
  flexible: 12,
  "1month": 1,
  "3months": 3,
  "6months": 6,
  "1year": 12,
};

const PERIOD_LABELS: Record<string, string> = {
  flexible: "Daily interest (compounding)",
  "1month": "1 month estimate",
  "3months": "3 month estimate",
  "6months": "6 month estimate",
  "1year": "Annual estimate",
};

interface CheckingAccountBasic {
  id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  currency: string;
}

interface SavingsAccountExtended extends SavingsAccount {
  currency: string;
  lock_period: string;
  lock_end_date: string | null;
  start_date: string | null;
  linked_account_id: string | null;
  original_balance: number;
  matured: boolean;
}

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

function calculateLockEndDate(
  startDate: string,
  lockPeriod: string,
): string | null {
  if (lockPeriod === "flexible") return null;
  const period = LOCK_PERIODS.find((p) => p.value === lockPeriod);
  if (!period || period.months === 0) return null;
  const date = new Date(startDate);
  date.setMonth(date.getMonth() + period.months);
  return date.toISOString().split("T")[0];
}

function getDaysRemaining(lockEndDate: string): number {
  const end = new Date(lockEndDate);
  const now = new Date();
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function getLockStatus(acc: SavingsAccountExtended) {
  if (!acc.lock_period || acc.lock_period === "flexible") {
    return {
      isLocked: false,
      daysRemaining: 0,
      label: "Flexible",
      color: "text-indigo-400 bg-indigo-500/10",
    };
  }
  if (!acc.lock_end_date) {
    return {
      isLocked: false,
      daysRemaining: 0,
      label: "Flexible",
      color: "text-indigo-400 bg-indigo-500/10",
    };
  }
  const days = getDaysRemaining(acc.lock_end_date);
  if (days <= 0) {
    return {
      isLocked: false,
      daysRemaining: 0,
      label: "Lock expired",
      color: "text-primary bg-primary/10",
    };
  }
  return {
    isLocked: true,
    daysRemaining: days,
    label: `Locked — ${days}d left`,
    color: "text-amber-500 bg-amber-500/10",
  };
}

function getPeriodEstimate(
  balance: number,
  interestRate: number,
  lockPeriod: string,
): number {
  const months = PERIOD_MONTHS[lockPeriod] ?? 12;
  return balance * (interestRate / 100) * (months / 12);
}

function getDailyInterest(balance: number, interestRate: number): number {
  return (balance * (interestRate / 100)) / 365;
}

export default function Savings() {
  const [accounts, setAccounts] = useState<SavingsAccountExtended[]>([]);
  const [checkingAccounts, setCheckingAccounts] = useState<
    CheckingAccountBasic[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [showMatured, setShowMatured] = useState(false);
  const [editModal, setEditModal] = useState<SavingsAccountExtended | null>(
    null,
  );
  const [addModal, setAddModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [redeemConfirm, setRedeemConfirm] =
    useState<SavingsAccountExtended | null>(null);
  const [newBalance, setNewBalance] = useState("");
  const [balanceNote, setBalanceNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
  });
  const [newAccount, setNewAccount] = useState({
    bank_name: "",
    account_name: "",
    balance: "",
    interest_rate: "",
    currency: "EUR",
    notes: "",
    start_date: new Date().toISOString().split("T")[0],
    lock_period: "flexible",
    linked_account_id: "",
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  const fetchAccounts = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("savings_accounts")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    if (error) toast.error("Failed to load savings accounts: " + error.message);
    else setAccounts((data || []) as SavingsAccountExtended[]);
    setLoading(false);
  }, [workspaceId]);

  const fetchCheckingAccounts = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("checking_accounts")
      .select("id, bank_name, account_name, balance, currency")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("bank_name", { ascending: true });
    setCheckingAccounts((data || []) as CheckingAccountBasic[]);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchAccounts();
      fetchCheckingAccounts();
    }, [fetchAccounts, fetchCheckingAccounts]),
  );

  useEffect(() => {
    fetchAccounts();
    fetchCheckingAccounts();
    fetchExchangeRates().then(setRates);
  }, [fetchAccounts, fetchCheckingAccounts]);

  const filteredAccounts = accounts.filter((acc) =>
    showMatured ? acc.matured === true : acc.matured !== true,
  );

  const activeCount = accounts.filter((a) => !a.matured).length;
  const maturedCount = accounts.filter((a) => a.matured).length;

  const totalInUSD = filteredAccounts.reduce((sum, acc) => {
    const rate = rates[acc.currency || "USD"] || 1;
    return sum + acc.balance / rate;
  }, 0);

  const handleAddAccount = async () => {
    if (!userId || !workspaceId) {
      toast.error("No user ID");
      return;
    }
    if (!newAccount.bank_name || !newAccount.account_name) {
      toast.error("Please fill in bank name and account name");
      return;
    }
    if (!newAccount.linked_account_id) {
      toast.error("Please select a linked checking account");
      return;
    }
    const amount = parseFloat(newAccount.balance) || 0;
    if (amount <= 0) {
      toast.error("Please enter a valid balance");
      return;
    }
    const linkedAccount = checkingAccounts.find(
      (a) => a.id === newAccount.linked_account_id,
    );
    if (!linkedAccount) {
      toast.error("Linked account not found");
      return;
    }
    if (linkedAccount.balance < amount) {
      toast.error(
        `Insufficient balance. Available: ${formatWithCurrency(linkedAccount.balance, linkedAccount.currency)}`,
      );
      return;
    }
    setSaving(true);
    const lockEndDate = calculateLockEndDate(
      newAccount.start_date,
      newAccount.lock_period,
    );
    const { error } = await supabase.from("savings_accounts").insert({
      user_id: userId,
      workspace_id: workspaceId,
      bank_name: newAccount.bank_name,
      account_name: newAccount.account_name,
      balance: amount,
      original_balance: amount,
      interest_rate: parseFloat(newAccount.interest_rate) || 0,
      currency: newAccount.currency || "EUR",
      notes: newAccount.notes || null,
      start_date: newAccount.start_date,
      lock_period: newAccount.lock_period,
      lock_end_date: lockEndDate,
      is_locked: newAccount.lock_period !== "flexible",
      linked_account_id: newAccount.linked_account_id,
      matured: false,
    });
    if (error) {
      toast.error("Failed to add account: " + error.message);
      setSaving(false);
      return;
    }
    const newCheckingBalance = parseFloat(
      (linkedAccount.balance - amount).toFixed(2),
    );
    await supabase
      .from("checking_accounts")
      .update({ balance: newCheckingBalance })
      .eq("id", linkedAccount.id);
    await supabase.from("notifications").insert({
      user_id: userId,
      workspace_id: workspaceId,
      title: "Savings Account Created",
      message: `${newAccount.account_name} created with ${formatWithCurrency(amount, newAccount.currency)}. Deducted from ${linkedAccount.account_name}.${newAccount.lock_period !== "flexible" ? ` Locked until ${lockEndDate}.` : " Flexible — earning daily interest."}`,
      type: "info",
      is_read: false,
    });
    toast.success(
      `Savings account created — ${formatWithCurrency(amount, newAccount.currency)} deducted from ${linkedAccount.account_name}`,
    );
    notify.accountAdded(newAccount.bank_name, newAccount.account_name, amount);
    setAddModal(false);
    setNewAccount({
      bank_name: "",
      account_name: "",
      balance: "",
      interest_rate: "",
      currency: "EUR",
      notes: "",
      start_date: new Date().toISOString().split("T")[0],
      lock_period: "flexible",
      linked_account_id: "",
    });
    fetchAccounts();
    fetchCheckingAccounts();
    setSaving(false);
  };

  const handleRedeem = async () => {
    if (!redeemConfirm || !userId || !workspaceId) return;
    if (!redeemConfirm.linked_account_id) {
      toast.error("No linked checking account found");
      return;
    }
    setSaving(true);
    const { data: checkingData } = await supabase
      .from("checking_accounts")
      .select("*")
      .eq("id", redeemConfirm.linked_account_id)
      .single();
    if (!checkingData) {
      toast.error("Linked checking account not found");
      setSaving(false);
      return;
    }
    const currentBalance = parseFloat(redeemConfirm.balance.toString());
    const originalBalance = parseFloat(
      (redeemConfirm.original_balance || redeemConfirm.balance).toString(),
    );
    const earned = Math.max(0, currentBalance - originalBalance);
    const newCheckingBalance = parseFloat(
      (checkingData.balance + currentBalance).toFixed(2),
    );
    const { error } = await supabase
      .from("checking_accounts")
      .update({ balance: newCheckingBalance })
      .eq("id", redeemConfirm.linked_account_id);
    if (error) {
      toast.error("Failed to redeem: " + error.message);
      setSaving(false);
      return;
    }
    await supabase
      .from("savings_accounts")
      .update({ matured: true })
      .eq("id", redeemConfirm.id);
    await supabase.from("notifications").insert({
      user_id: userId,
      workspace_id: workspaceId,
      title: "Savings Redeemed",
      message: `Your flexible savings '${redeemConfirm.account_name}' has been redeemed. ${formatWithCurrency(currentBalance, redeemConfirm.currency || "USD")}${earned > 0 ? ` (including ${formatWithCurrency(earned, redeemConfirm.currency || "USD")} earned interest)` : ""} added back to ${checkingData.account_name}.`,
      type: "success",
      is_read: false,
    });
    toast.success(
      `${formatWithCurrency(currentBalance, redeemConfirm.currency || "USD")} redeemed and added to ${checkingData.account_name}`,
    );
    setRedeemConfirm(null);
    fetchAccounts();
    fetchCheckingAccounts();
    setSaving(false);
  };

  const handleEditBalance = async () => {
    if (!editModal || !newBalance) return;
    setSaving(true);
    const newBal = parseFloat(newBalance);
    const { error } = await supabase
      .from("savings_accounts")
      .update({ balance: newBal })
      .eq("id", editModal.id)
      .eq("workspace_id", workspaceId);
    if (error) toast.error("Failed to update balance: " + error.message);
    else {
      toast.success("Balance updated");
      notify.balanceUpdated(editModal.account_name, editModal.balance, newBal);
      fetchAccounts();
    }
    setSaving(false);
    setEditModal(null);
    setNewBalance("");
    setBalanceNote("");
  };

  const handleDelete = async (id: string) => {
    const account = accounts.find((a) => a.id === id);
    const { error } = await supabase
      .from("savings_accounts")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspaceId);
    if (error) toast.error("Failed to delete account: " + error.message);
    else {
      toast.success("Account deleted");
      notify.accountDeleted(
        account?.account_name || "Account",
        account?.bank_name || "",
      );
      fetchAccounts();
    }
    setDeleteConfirm(null);
  };

  const lockEndPreview =
    newAccount.lock_period !== "flexible"
      ? calculateLockEndDate(newAccount.start_date, newAccount.lock_period)
      : null;

  const addPreviewEstimate =
    newAccount.balance && newAccount.interest_rate
      ? getPeriodEstimate(
          parseFloat(newAccount.balance) || 0,
          parseFloat(newAccount.interest_rate) || 0,
          newAccount.lock_period,
        )
      : null;

  const addDailyInterest =
    newAccount.balance &&
    newAccount.interest_rate &&
    newAccount.lock_period === "flexible"
      ? getDailyInterest(
          parseFloat(newAccount.balance) || 0,
          parseFloat(newAccount.interest_rate) || 0,
        )
      : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Savings Accounts
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {showMatured ? (
              <span>
                {maturedCount} ended account{maturedCount !== 1 ? "s" : ""}
              </span>
            ) : (
              <>
                Total:{" "}
                <span className="text-lg font-semibold text-primary">
                  $
                  {totalInUSD.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  USD
                </span>
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowMatured((p) => !p)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${showMatured ? "bg-primary/10 text-primary border border-primary/30" : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"}`}
          >
            {showMatured ? (
              <>
                <Unlock className="h-4 w-4" /> Show Active ({activeCount})
              </>
            ) : (
              <>
                <TrendingUp className="h-4 w-4" /> Show Ended ({maturedCount})
              </>
            )}
          </button>
          {!showMatured && (
            <button
              onClick={() => setAddModal(true)}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" /> Add Account
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : filteredAccounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title={
            showMatured
              ? "No ended savings accounts"
              : "No savings accounts yet"
          }
          description={
            showMatured
              ? "Redeemed or matured accounts will appear here"
              : "Add your first one to start tracking"
          }
          action={
            !showMatured ? (
              <button
                onClick={() => setAddModal(true)}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                Add Account
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredAccounts.map((acc) => {
            const lockStatus = getLockStatus(acc);
            const lockPeriod = acc.lock_period || "flexible";
            const estimate = getPeriodEstimate(
              acc.balance,
              acc.interest_rate,
              lockPeriod,
            );
            const dailyInterest = getDailyInterest(
              acc.balance,
              acc.interest_rate,
            );
            const periodLabel = PERIOD_LABELS[lockPeriod] || "Annual estimate";
            const currency = acc.currency || "USD";
            const isFlexible = lockPeriod === "flexible";
            const isMatured = acc.matured === true;
            const linkedAcc = checkingAccounts.find(
              (c) => c.id === acc.linked_account_id,
            );
            const originalBalance = parseFloat(
              (acc.original_balance || acc.balance).toString(),
            );
            const currentBalance = parseFloat(acc.balance.toString());
            const earnedFlexible =
              isFlexible && originalBalance > 0
                ? Math.max(0, currentBalance - originalBalance)
                : 0;
            const earnedLocked = !isFlexible
              ? getPeriodEstimate(
                  originalBalance || currentBalance,
                  acc.interest_rate,
                  lockPeriod,
                )
              : 0;
            const totalEarned = isFlexible ? earnedFlexible : earnedLocked;

            return (
              <div
                key={acc.id}
                className={`rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation ${isMatured ? "border border-border/50" : ""}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {acc.bank_name}
                    </p>
                    <p className="mt-0.5 text-sm text-foreground">
                      {acc.account_name}
                    </p>
                    {linkedAcc && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Linked to {linkedAcc.account_name}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {currency}
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                      {acc.interest_rate}% APY
                    </span>
                  </div>
                </div>
                {isMatured && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {isFlexible ? "Redeemed" : "Matured"}
                    </span>
                  </div>
                )}
                <p className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
                  {formatWithCurrency(currentBalance, currency)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  ≈ $
                  {(currentBalance / (rates[currency] || 1)).toLocaleString(
                    "en-US",
                    { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                  )}{" "}
                  USD
                </p>
                {isMatured ? (
                  <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">
                      Total earned
                    </p>
                    <p className="text-sm font-semibold text-primary">
                      +{formatWithCurrency(totalEarned, currency)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      at {acc.interest_rate}% APY —{" "}
                      {isFlexible
                        ? "flexible compounding"
                        : PERIOD_LABELS[lockPeriod]}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg border border-border bg-muted/40 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">
                      {periodLabel}
                    </p>
                    {isFlexible ? (
                      <>
                        <p className="text-sm font-semibold text-primary">
                          +{formatWithCurrency(dailyInterest, currency)}/day
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Compounding daily at {acc.interest_rate}% APY
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-primary">
                          +{formatWithCurrency(estimate, currency)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          at {acc.interest_rate}% APY
                        </p>
                      </>
                    )}
                  </div>
                )}
                <div className="mt-3 flex items-center gap-1.5">
                  {lockStatus.isLocked ? (
                    <Lock className="h-3 w-3 text-amber-500" />
                  ) : (
                    <Unlock className="h-3 w-3 text-muted-foreground" />
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${lockStatus.color}`}
                  >
                    {lockStatus.label}
                  </span>
                  {acc.lock_end_date && lockStatus.isLocked && (
                    <span className="text-[11px] text-muted-foreground">
                      until {formatDate(acc.lock_end_date)}
                    </span>
                  )}
                </div>
                {acc.start_date && (
                  <div className="mt-1 flex items-center gap-1.5">
                    <Calendar className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground">
                      Started {formatDate(acc.start_date)}
                    </span>
                  </div>
                )}
                <div className="mt-3 flex items-end gap-[2px] h-6">
                  {[40, 42, 41, 44, 43, 45, 44, 46, 45, 47].map((v, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-sm ${isMatured ? "bg-muted/40" : "bg-primary/20"}`}
                      style={{ height: `${(v / 47) * 100}%` }}
                    />
                  ))}
                </div>
                {!isMatured && (
                  <div className="mt-4 flex gap-2">
                    {isFlexible && acc.linked_account_id && (
                      <button
                        onClick={() => setRedeemConfirm(acc)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-primary/10 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                      >
                        <ArrowDownLeft className="h-3 w-3" /> Redeem
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setEditModal(acc);
                        setNewBalance(acc.balance.toString());
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-muted py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <Pencil className="h-3 w-3" /> Edit Balance
                    </button>
                    <button
                      onClick={() => setDeleteConfirm(acc.id)}
                      className="flex items-center justify-center rounded-md bg-muted px-3 py-2 text-xs text-destructive transition-colors hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            {showMatured ? "Ended Accounts Summary" : "All Accounts Overview"}
          </h3>
          <span className="text-xs text-muted-foreground">
            {showMatured ? (
              <span className="font-medium text-primary">
                Total earned: +$
                {accounts
                  .filter((a) => a.matured)
                  .reduce((sum, acc) => {
                    const lp = acc.lock_period || "flexible";
                    const ob = parseFloat(
                      (acc.original_balance || 0).toString(),
                    );
                    const cb = parseFloat(acc.balance.toString());
                    const earned =
                      lp === "flexible"
                        ? Math.max(0, cb - ob)
                        : getPeriodEstimate(ob || cb, acc.interest_rate, lp);
                    const rate = rates[acc.currency || "USD"] || 1;
                    return sum + earned / rate;
                  }, 0)
                  .toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                USD
              </span>
            ) : (
              <>
                Combined total:{" "}
                <span className="font-medium text-primary">
                  $
                  {totalInUSD.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  USD
                </span>
              </>
            )}
          </span>
        </div>
        {filteredAccounts.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No accounts to show
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Bank",
                    "Account",
                    "Balance",
                    "In USD",
                    "Rate",
                    showMatured ? "Total Earned" : "Period Est.",
                    "Lock",
                    "Lock Ends",
                    "Start Date",
                    "Linked Account",
                    "Status",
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
                {filteredAccounts.map((acc) => {
                  const lockStatus = getLockStatus(acc);
                  const lockPeriod = acc.lock_period || "flexible";
                  const estimate = getPeriodEstimate(
                    acc.balance,
                    acc.interest_rate,
                    lockPeriod,
                  );
                  const dailyInterest = getDailyInterest(
                    acc.balance,
                    acc.interest_rate,
                  );
                  const isFlexible = lockPeriod === "flexible";
                  const currency = acc.currency || "USD";
                  const linkedAcc = checkingAccounts.find(
                    (c) => c.id === acc.linked_account_id,
                  );
                  const isMatured = acc.matured === true;
                  const originalBalance = parseFloat(
                    (acc.original_balance || 0).toString(),
                  );
                  const currentBalance = parseFloat(acc.balance.toString());
                  const earnedFlexible =
                    isFlexible && originalBalance > 0
                      ? Math.max(0, currentBalance - originalBalance)
                      : 0;
                  const earnedLocked = !isFlexible
                    ? getPeriodEstimate(
                        originalBalance || currentBalance,
                        acc.interest_rate,
                        lockPeriod,
                      )
                    : 0;
                  const totalEarned = isFlexible
                    ? earnedFlexible
                    : earnedLocked;
                  return (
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
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatWithCurrency(currentBalance, currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        $
                        {(
                          currentBalance / (rates[currency] || 1)
                        ).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {acc.interest_rate}%
                      </td>
                      <td className="py-2.5 pr-4 text-xs">
                        {showMatured ? (
                          <div>
                            <p className="font-medium text-primary">
                              +{formatWithCurrency(totalEarned, currency)}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {isFlexible
                                ? "compounding"
                                : PERIOD_LABELS[lockPeriod]}
                            </p>
                          </div>
                        ) : isFlexible ? (
                          <div>
                            <p className="font-medium text-primary">
                              +{formatWithCurrency(dailyInterest, currency)}/day
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              compounding
                            </p>
                          </div>
                        ) : (
                          <div>
                            <p className="font-medium text-primary">
                              +{formatWithCurrency(estimate, currency)}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {PERIOD_LABELS[lockPeriod]}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${lockStatus.color}`}
                        >
                          {lockStatus.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {acc.lock_end_date
                          ? formatDate(acc.lock_end_date)
                          : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {acc.start_date ? formatDate(acc.start_date) : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {linkedAcc
                          ? `${linkedAcc.account_name} (${linkedAcc.bank_name})`
                          : "—"}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${isMatured ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}
                        >
                          {isMatured
                            ? isFlexible
                              ? "Redeemed"
                              : "Matured"
                            : "Active"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <td
                    colSpan={3}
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
                  <td colSpan={7} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {redeemConfirm && (
        <Modal onClose={() => setRedeemConfirm(null)} title="Redeem Savings">
          <div className="space-y-4">
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-3">
              <p className="text-xs text-muted-foreground">Amount to redeem</p>
              <p className="text-xl font-bold text-primary">
                {formatWithCurrency(
                  redeemConfirm.balance,
                  redeemConfirm.currency || "USD",
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Includes all accumulated interest
              </p>
            </div>
            {(() => {
              const linkedAcc = checkingAccounts.find(
                (c) => c.id === redeemConfirm.linked_account_id,
              );
              return linkedAcc ? (
                <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Will be added to
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {linkedAcc.account_name} — {linkedAcc.bank_name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Current:{" "}
                    {formatWithCurrency(
                      linkedAcc.balance,
                      linkedAcc.currency || "USD",
                    )}
                  </p>
                  <p className="text-[11px] font-medium text-primary">
                    After:{" "}
                    {formatWithCurrency(
                      linkedAcc.balance + redeemConfirm.balance,
                      linkedAcc.currency || "USD",
                    )}
                  </p>
                </div>
              ) : null;
            })()}
            <p className="text-xs text-muted-foreground">
              This will end your flexible savings and transfer all funds back to
              your checking account.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setRedeemConfirm(null)}
                className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                Cancel
              </button>
              <button
                onClick={handleRedeem}
                disabled={saving}
                className="flex-1 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50"
              >
                {saving ? "Redeeming…" : "Confirm Redeem"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {editModal && (
        <Modal onClose={() => setEditModal(null)} title="Edit Balance">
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
            {getLockStatus(editModal).isLocked && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
                <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <p className="text-xs text-amber-500">
                  This account is locked until{" "}
                  {formatDate(editModal.lock_end_date!)}. Editing is for record
                  keeping only.
                </p>
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                New Balance
              </label>
              <input
                type="number"
                step="0.01"
                value={newBalance}
                onChange={(e) => setNewBalance(e.target.value)}
                placeholder="Enter new balance"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Note (optional)
              </label>
              <input
                value={balanceNote}
                onChange={(e) => setBalanceNote(e.target.value)}
                placeholder="e.g. Monthly deposit"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleEditBalance}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Updating…" : "Update Balance"}
            </button>
          </div>
        </Modal>
      )}

      {addModal && (
        <Modal onClose={() => setAddModal(false)} title="Add Savings Account">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Linked Checking Account{" "}
                <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <select
                  value={newAccount.linked_account_id}
                  onChange={(e) => {
                    const acc = checkingAccounts.find(
                      (a) => a.id === e.target.value,
                    );
                    setNewAccount((p) => ({
                      ...p,
                      linked_account_id: e.target.value,
                      bank_name: acc ? acc.bank_name : p.bank_name,
                      currency: acc ? acc.currency : p.currency,
                    }));
                  }}
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">Select checking account</option>
                  {checkingAccounts.map((acc) => (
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
              {newAccount.linked_account_id &&
                (() => {
                  const linkedAcc = checkingAccounts.find(
                    (a) => a.id === newAccount.linked_account_id,
                  );
                  return linkedAcc ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Available:{" "}
                      {formatWithCurrency(
                        linkedAcc.balance,
                        linkedAcc.currency || "USD",
                      )}
                    </p>
                  ) : null;
                })()}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Account Name
              </label>
              <input
                type="text"
                value={newAccount.account_name}
                placeholder="e.g. Emergency Fund"
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, account_name: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Bank Name
              </label>
              <input
                type="text"
                value={newAccount.bank_name}
                placeholder="e.g. Deutsche Bank"
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, bank_name: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Amount to Save
              </label>
              <input
                type="number"
                value={newAccount.balance}
                placeholder="e.g. 10000.00"
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, balance: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {newAccount.balance &&
                newAccount.linked_account_id &&
                (() => {
                  const linkedAcc = checkingAccounts.find(
                    (a) => a.id === newAccount.linked_account_id,
                  );
                  const amount = parseFloat(newAccount.balance) || 0;
                  if (!linkedAcc) return null;
                  const insufficient = amount > linkedAcc.balance;
                  return (
                    <p
                      className={`mt-1 text-[11px] ${insufficient ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      {insufficient
                        ? `Insufficient — max ${formatWithCurrency(linkedAcc.balance, linkedAcc.currency)}`
                        : `Remaining after: ${formatWithCurrency(linkedAcc.balance - amount, linkedAcc.currency)}`}
                    </p>
                  );
                })()}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Interest Rate (%)
              </label>
              <input
                type="number"
                value={newAccount.interest_rate}
                placeholder="e.g. 3.5"
                onChange={(e) =>
                  setNewAccount((p) => ({
                    ...p,
                    interest_rate: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Start Date
              </label>
              <input
                type="date"
                value={newAccount.start_date}
                onChange={(e) =>
                  setNewAccount((p) => ({ ...p, start_date: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Lock Period
              </label>
              <div className="grid grid-cols-2 gap-2">
                {LOCK_PERIODS.map((period) => (
                  <button
                    key={period.value}
                    type="button"
                    onClick={() =>
                      setNewAccount((p) => ({
                        ...p,
                        lock_period: period.value,
                      }))
                    }
                    className={`rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${newAccount.lock_period === period.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted text-foreground hover:bg-accent"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      {period.value === "flexible" ? (
                        <Unlock className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      {period.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            {lockEndPreview && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
                <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <p className="text-xs text-amber-500">
                  Locked until{" "}
                  <span className="font-semibold">
                    {formatDate(lockEndPreview)}
                  </span>
                </p>
              </div>
            )}
            {newAccount.lock_period === "flexible" && (
              <div className="flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2.5">
                <Unlock className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                <p className="text-xs text-indigo-400">
                  Flexible — earns daily compounding interest. Redeem anytime.
                </p>
              </div>
            )}
            {addPreviewEstimate !== null && addPreviewEstimate > 0 && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">
                  {newAccount.lock_period === "flexible"
                    ? "Daily interest"
                    : PERIOD_LABELS[newAccount.lock_period]}
                </p>
                {newAccount.lock_period === "flexible" && addDailyInterest ? (
                  <>
                    <p className="text-sm font-semibold text-primary">
                      +
                      {formatWithCurrency(
                        addDailyInterest,
                        newAccount.currency,
                      )}
                      /day
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Compounding daily
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-primary">
                      +
                      {formatWithCurrency(
                        addPreviewEstimate,
                        newAccount.currency,
                      )}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      at {newAccount.interest_rate}% APY
                    </p>
                  </>
                )}
              </div>
            )}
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
              {saving ? "Creating…" : "Create Savings Account"}
            </button>
          </div>
        </Modal>
      )}

      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Account">
          <p className="text-sm text-muted-foreground">
            Are you sure? This will not return funds to your checking account.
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
