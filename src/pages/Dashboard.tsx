import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet,
  Landmark,
  TrendingUp,
  Bitcoin,
  ArrowLeftRight,
  Bell,
  Lock,
  RefreshCw,
  X,
  Unlock,
  Eye,
  EyeOff,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId, authFetch } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { toast } from "sonner";
import { notify } from "@/lib/notifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

const API_URL = import.meta.env.VITE_API_URL || "";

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

const HIDE_ALL_KEY = "fintrack_hide_all_balances";
const HIDDEN = "••••••";

interface CheckingAccount {
  id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  currency: string;
  account_type: string;
  notes: string | null;
  user_id: string;
  workspace_id: string;
}
interface SavingsAccount {
  id: string;
  bank_name: string;
  account_name: string;
  balance: number;
  original_balance: number;
  interest_rate: number;
  currency: string;
  lock_period: string;
  lock_end_date: string | null;
  is_locked: boolean;
  linked_account_id: string;
  matured: boolean;
  notes: string | null;
  start_date: string;
  user_id: string;
  workspace_id: string;
}
interface StockHolding {
  id: string;
  ticker: string;
  company_name: string;
  shares: number;
  avg_buy_price: number;
  current_price: number;
  currency: string;
  user_id: string;
  workspace_id: string;
}
interface CryptoHolding {
  id: string;
  coin_id: string;
  symbol: string;
  coin_name: string;
  amount: number;
  avg_buy_price: number;
  current_price?: number;
  currency: string;
  user_id: string;
  workspace_id: string;
}
interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}
interface Transfer {
  id: string;
  amount: number;
  from_currency: string;
  to_currency: string;
  transferred_at: string;
  from: { account_name: string; bank_name: string } | null;
  to: { account_name: string; bank_name: string } | null;
}

async function fetchExchangeRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    const data = await res.json();
    return data.rates || {};
  } catch {
    return { EUR: 0.92, GBP: 0.79, USD: 1 };
  }
}

function formatUSD(amount: number): string {
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatWithCurrency(amount: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] || currency + " ";
  return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getDaysRemaining(lockEndDate: string): number {
  const end = new Date(lockEndDate);
  const now = new Date();
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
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

function DonutChart({
  segments,
  size = 160,
}: {
  segments: { value: number; color: string; label: string }[];
  size?: number;
}) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  if (total === 0) return null;
  const cx = size / 2,
    cy = size / 2;
  const r = size / 2 - 16,
    innerR = r * 0.6;
  let currentAngle = -90;
  const paths = segments.map((seg) => {
    const pct = seg.value / total;
    const angle = pct * 360;
    const startAngle = (currentAngle * Math.PI) / 180;
    const endAngle = ((currentAngle + angle) * Math.PI) / 180;
    currentAngle += angle;
    const x1 = cx + r * Math.cos(startAngle),
      y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle),
      y2 = cy + r * Math.sin(endAngle);
    const ix1 = cx + innerR * Math.cos(startAngle),
      iy1 = cy + innerR * Math.sin(startAngle);
    const ix2 = cx + innerR * Math.cos(endAngle),
      iy2 = cy + innerR * Math.sin(endAngle);
    const largeArc = angle > 180 ? 1 : 0;
    return {
      d: `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix1} ${iy1} Z`,
      color: seg.color,
    };
  });
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {paths.map((p, i) => (
        <path key={i} d={p.d} fill={p.color} opacity={0.85} />
      ))}
    </svg>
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

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <select
          value={value}
          onChange={onChange}
          className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {children}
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
  );
}

function InputField({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder: string;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
      />
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const userId = getUserId();
  const workspaceId = getWorkspaceId();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
  });
  const [activeModal, setActiveModal] = useState<
    "account" | "savings" | "stock" | "crypto" | "transfer" | null
  >(null);
  const [checkingAccounts, setCheckingAccounts] = useState<CheckingAccount[]>(
    [],
  );
  const [savingsAccounts, setSavingsAccounts] = useState<SavingsAccount[]>([]);
  const [stocks, setStocks] = useState<StockHolding[]>([]);
  const [crypto, setCrypto] = useState<CryptoHolding[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<
    Notification[]
  >([]);
  const [recentTransfers, setRecentTransfers] = useState<Transfer[]>([]);

  // Hide balances — shared with Accounts page via localStorage
  const [hideAll, setHideAll] = useState<boolean>(
    () => localStorage.getItem(HIDE_ALL_KEY) === "true",
  );
  const toggleHideAll = () => {
    const next = !hideAll;
    setHideAll(next);
    localStorage.setItem(HIDE_ALL_KEY, String(next));
  };

  const [accountForm, setAccountForm] = useState({
    bank_name: "",
    account_name: "",
    balance: "",
    currency: "EUR",
    account_type: "checking",
    notes: "",
  });
  const [savingsForm, setSavingsForm] = useState({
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
  const [stockForm, setStockForm] = useState({
    ticker: "",
    company_name: "",
    shares: "",
    avg_buy_price: "",
    currency: "USD",
  });
  const [cryptoForm, setCryptoForm] = useState({
    coin_id: "",
    symbol: "",
    coin_name: "",
    amount: "",
    avg_buy_price: "",
  });
  const [transferForm, setTransferForm] = useState({
    from_account_id: "",
    to_account_id: "",
    amount: "",
    note: "",
  });

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!workspaceId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const [
        checkingRes,
        savingsRes,
        stocksRes,
        cryptoRes,
        notifsRes,
        transfersRes,
      ] = await Promise.all([
        supabase
          .from("checking_accounts")
          .select("*")
          .eq("workspace_id", workspaceId)
          .eq("is_active", true),
        supabase
          .from("savings_accounts")
          .select("*")
          .eq("workspace_id", workspaceId)
          .eq("matured", false),
        supabase
          .from("stock_holdings")
          .select("*")
          .eq("workspace_id", workspaceId)
          .eq("is_active", true),
        supabase
          .from("crypto_holdings")
          .select("*")
          .eq("workspace_id", workspaceId)
          .eq("is_active", true),
        supabase
          .from("notifications")
          .select("*")
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("account_transfers")
          .select(
            `*, from:from_account_id(account_name, bank_name), to:to_account_id(account_name, bank_name)`,
          )
          .eq("workspace_id", workspaceId)
          .order("transferred_at", { ascending: false })
          .limit(3),
      ]);

      setCheckingAccounts((checkingRes.data || []) as CheckingAccount[]);
      setSavingsAccounts((savingsRes.data || []) as SavingsAccount[]);
      setRecentNotifications((notifsRes.data || []) as Notification[]);
      setRecentTransfers((transfersRes.data || []) as Transfer[]);

      const holdingsData = (stocksRes.data || []) as StockHolding[];
      if (holdingsData.length > 0) {
        try {
          const res = await authFetch(`${API_URL}/api/stocks/prices`);
          if (res.ok) {
            const prices = (await res.json()) as {
              ticker: string;
              current_price: number;
            }[];
            prices.forEach((p) => {
              const h = holdingsData.find((s) => s.ticker === p.ticker);
              if (h && p.current_price) h.current_price = p.current_price;
            });
          }
        } catch (_) {
          // prices unavailable
        }
      }
      setStocks(holdingsData);

      const cryptoData = (cryptoRes.data || []) as CryptoHolding[];
      if (cryptoData.length > 0) {
        try {
          const ids = cryptoData.map((c) => c.coin_id).join(",");
          const res = await fetch(
            `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
          );
          const prices = (await res.json()) as Record<string, { usd: number }>;
          cryptoData.forEach((c) => {
            if (prices[c.coin_id]) c.current_price = prices[c.coin_id].usd;
          });
        } catch (_) {
          // prices unavailable
        }
      }
      setCrypto(cryptoData);

      if (!silent) setLoading(false);
      else setRefreshing(false);
    },
    [workspaceId],
  );

  useRealtimeSync(
    useCallback(() => {
      fetchAll(true);
    }, [fetchAll]),
  );
  useEffect(() => {
    fetchAll();
    fetchExchangeRates().then(setRates);
  }, [fetchAll]);

  const checkingTotal = checkingAccounts.reduce(
    (sum, acc) => sum + acc.balance / (rates[acc.currency || "USD"] || 1),
    0,
  );
  const savingsTotal = savingsAccounts.reduce(
    (sum, acc) => sum + acc.balance / (rates[acc.currency || "USD"] || 1),
    0,
  );
  const stocksValue = stocks.reduce(
    (sum, s) => sum + (s.current_price || s.avg_buy_price) * s.shares,
    0,
  );
  const stocksCost = stocks.reduce(
    (sum, s) => sum + s.avg_buy_price * s.shares,
    0,
  );
  const stocksPL = stocksValue - stocksCost;
  const stocksPLPct = stocksCost > 0 ? (stocksPL / stocksCost) * 100 : 0;
  const cryptoValue = crypto.reduce(
    (sum, c) => sum + (c.current_price || c.avg_buy_price) * c.amount,
    0,
  );
  const cryptoCost = crypto.reduce(
    (sum, c) => sum + c.avg_buy_price * c.amount,
    0,
  );
  const cryptoPL = cryptoValue - cryptoCost;
  const cryptoPLPct = cryptoCost > 0 ? (cryptoPL / cryptoCost) * 100 : 0;
  const netWorth = checkingTotal + savingsTotal + stocksValue + cryptoValue;
  const dailySavingsInterest = savingsAccounts
    .filter((a) => a.lock_period === "flexible")
    .reduce(
      (sum, a) =>
        sum +
        (a.balance * (a.interest_rate / 100)) /
          365 /
          (rates[a.currency || "USD"] || 1),
      0,
    );
  const upcomingExpirations = savingsAccounts
    .filter(
      (a) =>
        a.lock_end_date &&
        getDaysRemaining(a.lock_end_date) > 0 &&
        getDaysRemaining(a.lock_end_date) <= 30,
    )
    .sort(
      (a, b) =>
        getDaysRemaining(a.lock_end_date!) - getDaysRemaining(b.lock_end_date!),
    );

  const donutSegments = [
    { label: "Checking", value: checkingTotal, color: "#6366f1" },
    { label: "Savings", value: savingsTotal, color: "#10b981" },
    { label: "Stocks", value: stocksValue, color: "#f59e0b" },
    { label: "Crypto", value: cryptoValue, color: "#f97316" },
  ].filter((s) => s.value > 0);

  const fromAcc = checkingAccounts.find(
    (a) => a.id === transferForm.from_account_id,
  );
  const toAcc = checkingAccounts.find(
    (a) => a.id === transferForm.to_account_id,
  );
  const transferAmount = parseFloat(transferForm.amount) || 0;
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

  const linkedSavingsAcc = checkingAccounts.find(
    (a) => a.id === savingsForm.linked_account_id,
  );
  const savingsLockEndPreview =
    savingsForm.lock_period !== "flexible"
      ? calculateLockEndDate(savingsForm.start_date, savingsForm.lock_period)
      : null;

  const handleAddAccount = async () => {
    if (!userId || !workspaceId) return;
    if (!accountForm.bank_name || !accountForm.account_name) {
      toast.error("Please fill in bank name and account name");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("checking_accounts").insert({
      user_id: userId,
      workspace_id: workspaceId,
      bank_name: accountForm.bank_name,
      account_name: accountForm.account_name,
      balance: parseFloat(accountForm.balance) || 0,
      currency: accountForm.currency,
      account_type: accountForm.account_type,
      notes: accountForm.notes || null,
    });
    if (error) {
      toast.error("Failed: " + error.message);
      setSaving(false);
      return;
    }
    notify.checkingAdded(
      accountForm.bank_name,
      accountForm.account_name,
      parseFloat(accountForm.balance) || 0,
    );
    toast.success("Account added!");
    setActiveModal(null);
    setAccountForm({
      bank_name: "",
      account_name: "",
      balance: "",
      currency: "EUR",
      account_type: "checking",
      notes: "",
    });
    setSaving(false);
    navigate("/accounts");
  };

  const handleAddSavings = async () => {
    if (!userId || !workspaceId) return;
    if (!savingsForm.bank_name || !savingsForm.account_name) {
      toast.error("Fill in bank name and account name");
      return;
    }
    if (!savingsForm.linked_account_id) {
      toast.error("Select a linked checking account");
      return;
    }
    const amount = parseFloat(savingsForm.balance) || 0;
    if (amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (!linkedSavingsAcc || linkedSavingsAcc.balance < amount) {
      toast.error("Insufficient balance in checking account");
      return;
    }
    setSaving(true);
    const lockEndDate = calculateLockEndDate(
      savingsForm.start_date,
      savingsForm.lock_period,
    );
    const { error } = await supabase.from("savings_accounts").insert({
      user_id: userId,
      workspace_id: workspaceId,
      bank_name: savingsForm.bank_name,
      account_name: savingsForm.account_name,
      balance: amount,
      original_balance: amount,
      interest_rate: parseFloat(savingsForm.interest_rate) || 0,
      currency: savingsForm.currency,
      notes: savingsForm.notes || null,
      start_date: savingsForm.start_date,
      lock_period: savingsForm.lock_period,
      lock_end_date: lockEndDate,
      is_locked: savingsForm.lock_period !== "flexible",
      linked_account_id: savingsForm.linked_account_id,
      matured: false,
    });
    if (error) {
      toast.error("Failed: " + error.message);
      setSaving(false);
      return;
    }
    await supabase
      .from("checking_accounts")
      .update({
        balance: parseFloat((linkedSavingsAcc.balance - amount).toFixed(2)),
      })
      .eq("id", linkedSavingsAcc.id);
    await supabase.from("notifications").insert({
      user_id: userId,
      workspace_id: workspaceId,
      title: "Savings Account Created",
      message: `${savingsForm.account_name} created with ${formatWithCurrency(amount, savingsForm.currency)}.`,
      type: "info",
      is_read: false,
    });
    toast.success("Savings account created!");
    setActiveModal(null);
    setSavingsForm({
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
    setSaving(false);
    navigate("/savings");
  };

  const handleAddStock = async () => {
    if (!userId || !workspaceId) return;
    if (!stockForm.ticker) {
      toast.error("Enter a ticker symbol");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("stock_holdings").insert({
      user_id: userId,
      workspace_id: workspaceId,
      ticker: stockForm.ticker.toUpperCase(),
      company_name: stockForm.company_name,
      shares: parseFloat(stockForm.shares) || 0,
      avg_buy_price: parseFloat(stockForm.avg_buy_price) || 0,
      currency: stockForm.currency,
      is_active: true,
    });
    if (error) {
      toast.error("Failed: " + error.message);
      setSaving(false);
      return;
    }
    notify.stockAdded(
      stockForm.ticker.toUpperCase(),
      parseFloat(stockForm.shares) || 0,
    );
    toast.success("Stock added!");
    setActiveModal(null);
    setStockForm({
      ticker: "",
      company_name: "",
      shares: "",
      avg_buy_price: "",
      currency: "USD",
    });
    setSaving(false);
    navigate("/stocks");
  };

  const handleAddCrypto = async () => {
    if (!userId || !workspaceId) return;
    if (!cryptoForm.coin_id || !cryptoForm.symbol) {
      toast.error("Enter coin ID and symbol");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("crypto_holdings").insert({
      user_id: userId,
      workspace_id: workspaceId,
      coin_id: cryptoForm.coin_id.toLowerCase(),
      symbol: cryptoForm.symbol.toUpperCase(),
      coin_name: cryptoForm.coin_name,
      amount: parseFloat(cryptoForm.amount) || 0,
      avg_buy_price: parseFloat(cryptoForm.avg_buy_price) || 0,
      is_active: true,
    });
    if (error) {
      toast.error("Failed: " + error.message);
      setSaving(false);
      return;
    }
    notify.cryptoAdded(
      cryptoForm.symbol.toUpperCase(),
      parseFloat(cryptoForm.amount) || 0,
    );
    toast.success("Crypto added!");
    setActiveModal(null);
    setCryptoForm({
      coin_id: "",
      symbol: "",
      coin_name: "",
      amount: "",
      avg_buy_price: "",
    });
    setSaving(false);
    navigate("/crypto");
  };

  const handleTransfer = async () => {
    if (!userId || !workspaceId) return;
    if (!transferForm.from_account_id || !transferForm.to_account_id) {
      toast.error("Select both accounts");
      return;
    }
    if (transferForm.from_account_id === transferForm.to_account_id) {
      toast.error("Cannot transfer to same account");
      return;
    }
    if (!transferAmount || transferAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (!fromAcc || fromAcc.balance < transferAmount) {
      toast.error("Insufficient balance");
      return;
    }
    setSaving(true);
    let converted = transferAmount,
      rate = 1;
    if (fromAcc && toAcc && fromAcc.currency !== toAcc.currency) {
      const fr = rates[fromAcc.currency || "USD"] || 1;
      const tr = rates[toAcc.currency || "USD"] || 1;
      rate = tr / fr;
      converted = parseFloat((transferAmount * rate).toFixed(2));
    }
    const newFrom = parseFloat((fromAcc.balance - transferAmount).toFixed(2));
    const newTo = parseFloat((toAcc!.balance + converted).toFixed(2));
    await supabase
      .from("checking_accounts")
      .update({ balance: newFrom })
      .eq("id", fromAcc.id);
    await supabase
      .from("checking_accounts")
      .update({ balance: newTo })
      .eq("id", toAcc!.id);
    await supabase.from("account_transfers").insert({
      user_id: userId,
      workspace_id: workspaceId,
      from_account_id: fromAcc.id,
      to_account_id: toAcc!.id,
      amount: transferAmount,
      from_currency: fromAcc.currency || "USD",
      to_currency: toAcc!.currency || "USD",
      exchange_rate: rate,
      converted_amount: converted,
      note: transferForm.note || null,
      transferred_at: new Date().toISOString(),
    });
    toast.success(
      `Transferred ${formatWithCurrency(transferAmount, fromAcc.currency || "USD")} to ${toAcc!.account_name}`,
    );
    setActiveModal(null);
    setTransferForm({
      from_account_id: "",
      to_account_id: "",
      amount: "",
      note: "",
    });
    setSaving(false);
    navigate("/accounts/overview");
  };

  const notifDot: Record<string, string> = {
    success: "bg-primary",
    alert: "bg-destructive",
    warning: "bg-amber-500",
    info: "bg-indigo-500",
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {new Date().toLocaleDateString("en-US", {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>
        <button
          onClick={() => fetchAll(true)}
          disabled={refreshing}
          className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />{" "}
          Refresh
        </button>
      </div>

      {/* Quick Actions */}
      <div className="rounded-lg bg-card p-4 shadow-stroke">
        <div className="flex flex-wrap gap-2">
          {[
            {
              label: "Add Account",
              icon: Wallet,
              modal: "account" as const,
              color: "bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20",
            },
            {
              label: "Add Savings",
              icon: Landmark,
              modal: "savings" as const,
              color: "bg-primary/10 text-primary hover:bg-primary/20",
            },
            {
              label: "Add Stock",
              icon: TrendingUp,
              modal: "stock" as const,
              color: "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20",
            },
            {
              label: "Add Crypto",
              icon: Bitcoin,
              modal: "crypto" as const,
              color: "bg-orange-500/10 text-orange-500 hover:bg-orange-500/20",
            },
            {
              label: "Transfer",
              icon: ArrowLeftRight,
              modal: "transfer" as const,
              color: "bg-muted text-foreground hover:bg-accent",
            },
            {
              label: "Notifications",
              icon: Bell,
              modal: null as null,
              color: "bg-muted text-foreground hover:bg-accent",
            },
          ].map((action) => (
            <button
              key={action.label}
              onClick={() =>
                action.modal
                  ? setActiveModal(action.modal)
                  : navigate("/notifications")
              }
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors ${action.color}`}
            >
              <action.icon className="h-3.5 w-3.5" />
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {/* Net Worth Banner */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/20 via-primary/10 to-transparent border border-primary/20 p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Net Worth
            </p>
            <div className="mt-1 flex items-center gap-3">
              <p className="text-4xl font-bold tracking-tight text-foreground">
                {hideAll ? (
                  <span className="tracking-widest text-muted-foreground">
                    {HIDDEN}
                  </span>
                ) : (
                  formatUSD(netWorth)
                )}
              </p>
              <button
                onClick={toggleHideAll}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${hideAll ? "border-primary bg-primary/10 text-primary" : "border-border bg-card/50 text-muted-foreground hover:bg-accent hover:text-foreground"}`}
              >
                {hideAll ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                Checking {hideAll ? HIDDEN : formatUSD(checkingTotal)}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Savings {hideAll ? HIDDEN : formatUSD(savingsTotal)}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Stocks {hideAll ? HIDDEN : formatUSD(stocksValue)}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                Crypto {hideAll ? HIDDEN : formatUSD(cryptoValue)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="hidden md:block">
              <DonutChart segments={donutSegments} size={140} />
            </div>
            <div className="space-y-1.5">
              {donutSegments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center gap-2 text-xs"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ background: seg.color }}
                  />
                  <span className="text-muted-foreground w-16">
                    {seg.label}
                  </span>
                  <span className="font-medium text-foreground">
                    {netWorth > 0
                      ? Math.round((seg.value / netWorth) * 100)
                      : 0}
                    %
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <button
          onClick={() => navigate("/accounts")}
          className="rounded-lg bg-card p-4 shadow-stroke text-left transition-all hover:shadow-elevation hover:bg-accent/30"
        >
          <div className="flex items-center justify-between">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10">
              <Wallet className="h-4 w-4 text-indigo-400" />
            </div>
            <span className="text-[11px] text-muted-foreground">
              {checkingAccounts.length} accounts
            </span>
          </div>
          <p className="mt-3 text-lg font-bold text-foreground">
            {hideAll ? HIDDEN : formatUSD(checkingTotal)}
          </p>
          <p className="text-xs text-muted-foreground">Checking</p>
        </button>

        <button
          onClick={() => navigate("/savings")}
          className="rounded-lg bg-card p-4 shadow-stroke text-left transition-all hover:shadow-elevation hover:bg-accent/30"
        >
          <div className="flex items-center justify-between">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Landmark className="h-4 w-4 text-primary" />
            </div>
            <span className="text-[11px] text-muted-foreground">
              {savingsAccounts.length} accounts
            </span>
          </div>
          <p className="mt-3 text-lg font-bold text-foreground">
            {hideAll ? HIDDEN : formatUSD(savingsTotal)}
          </p>
          <p className="text-xs text-muted-foreground">Savings</p>
          {dailySavingsInterest > 0 && !hideAll && (
            <p className="mt-1 text-[11px] text-primary">
              +{formatUSD(dailySavingsInterest)}/day
            </p>
          )}
        </button>

        <button
          onClick={() => navigate("/stocks")}
          className="rounded-lg bg-card p-4 shadow-stroke text-left transition-all hover:shadow-elevation hover:bg-accent/30"
        >
          <div className="flex items-center justify-between">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
              <TrendingUp className="h-4 w-4 text-amber-500" />
            </div>
            <span
              className={`text-[11px] font-medium ${stocksPL >= 0 ? "text-primary" : "text-destructive"}`}
            >
              {stocksPL >= 0 ? "+" : ""}
              {stocksPLPct.toFixed(2)}%
            </span>
          </div>
          <p className="mt-3 text-lg font-bold text-foreground">
            {hideAll ? HIDDEN : formatUSD(stocksValue)}
          </p>
          <p className="text-xs text-muted-foreground">Stocks</p>
          {!hideAll && (
            <p
              className={`mt-1 text-[11px] font-medium ${stocksPL >= 0 ? "text-primary" : "text-destructive"}`}
            >
              {stocksPL >= 0 ? "+" : ""}
              {formatUSD(Math.abs(stocksPL))} P&L
            </p>
          )}
        </button>

        <button
          onClick={() => navigate("/crypto")}
          className="rounded-lg bg-card p-4 shadow-stroke text-left transition-all hover:shadow-elevation hover:bg-accent/30"
        >
          <div className="flex items-center justify-between">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/10">
              <Bitcoin className="h-4 w-4 text-orange-500" />
            </div>
            <span
              className={`text-[11px] font-medium ${cryptoPL >= 0 ? "text-primary" : "text-destructive"}`}
            >
              {cryptoPL >= 0 ? "+" : ""}
              {cryptoPLPct.toFixed(2)}%
            </span>
          </div>
          <p className="mt-3 text-lg font-bold text-foreground">
            {hideAll ? HIDDEN : formatUSD(cryptoValue)}
          </p>
          <p className="text-xs text-muted-foreground">Crypto</p>
          {!hideAll && (
            <p
              className={`mt-1 text-[11px] font-medium ${cryptoPL >= 0 ? "text-primary" : "text-destructive"}`}
            >
              {cryptoPL >= 0 ? "+" : ""}
              {formatUSD(Math.abs(cryptoPL))} P&L
            </p>
          )}
        </button>
      </div>

      {/* Middle row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              Checking Accounts
            </h3>
            <button
              onClick={() => navigate("/accounts")}
              className="text-[11px] text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {checkingAccounts.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No checking accounts yet
            </p>
          ) : (
            <div className="space-y-2">
              {checkingAccounts.slice(0, 4).map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2"
                >
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {acc.account_name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {acc.bank_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-foreground">
                      {hideAll
                        ? HIDDEN
                        : formatWithCurrency(
                            acc.balance,
                            acc.currency || "USD",
                          )}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {hideAll
                        ? ""
                        : formatUSD(
                            acc.balance / (rates[acc.currency || "USD"] || 1),
                          )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              Savings Accounts
            </h3>
            <button
              onClick={() => navigate("/savings")}
              className="text-[11px] text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {savingsAccounts.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No savings accounts yet
            </p>
          ) : (
            <div className="space-y-2">
              {savingsAccounts.slice(0, 4).map((acc) => {
                const isFlexible = acc.lock_period === "flexible";
                const dailyInt =
                  (acc.balance * (acc.interest_rate / 100)) / 365;
                const daysLeft = acc.lock_end_date
                  ? getDaysRemaining(acc.lock_end_date)
                  : null;
                return (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2"
                  >
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {acc.account_name}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-muted-foreground">
                          {acc.interest_rate}% APY
                        </span>
                        {isFlexible ? (
                          <span className="rounded-full bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-400">
                            Flexible
                          </span>
                        ) : daysLeft && daysLeft > 0 ? (
                          <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-500">
                            {daysLeft}d left
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-foreground">
                        {hideAll
                          ? HIDDEN
                          : formatWithCurrency(
                              acc.balance,
                              acc.currency || "USD",
                            )}
                      </p>
                      {isFlexible && !hideAll && (
                        <p className="text-[11px] text-primary">
                          +{formatWithCurrency(dailyInt, acc.currency || "USD")}
                          /day
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              Expiring Soon
            </h3>
            <Lock className="h-3.5 w-3.5 text-amber-500" />
          </div>
          {upcomingExpirations.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No locks expiring in 30 days
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingExpirations.map((acc) => {
                const days = getDaysRemaining(acc.lock_end_date!);
                const months: Record<string, number> = {
                  "1month": 1,
                  "3months": 3,
                  "6months": 6,
                  "1year": 12,
                };
                const m = months[acc.lock_period] || 0;
                const interest =
                  acc.balance * (acc.interest_rate / 100) * (m / 12);
                return (
                  <div
                    key={acc.id}
                    className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-foreground">
                        {acc.account_name}
                      </p>
                      <span className="text-[11px] font-medium text-amber-500">
                        {days}d left
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between">
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(acc.lock_end_date!)}
                      </p>
                      <p className="text-[11px] text-primary">
                        {hideAll
                          ? HIDDEN
                          : `+${formatWithCurrency(interest, acc.currency || "USD")}`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              Recent Transfers
            </h3>
            <button
              onClick={() => navigate("/accounts/overview")}
              className="text-[11px] text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {recentTransfers.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No transfers yet
            </p>
          ) : (
            <div className="space-y-2">
              {recentTransfers.map((t) => (
                <div key={t.id} className="rounded-lg bg-muted/40 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <ArrowLeftRight className="h-3 w-3 text-muted-foreground shrink-0" />
                    <p className="text-xs text-foreground truncate">
                      {t.from?.account_name} {"->"} {t.to?.account_name}
                    </p>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between">
                    <p className="text-[11px] text-muted-foreground">
                      {formatDate(t.transferred_at)}
                    </p>
                    <p className="text-[11px] font-medium text-foreground">
                      {hideAll
                        ? HIDDEN
                        : `${CURRENCY_SYMBOLS[t.from_currency] || ""}${Number(t.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              Recent Activity
            </h3>
            <button
              onClick={() => navigate("/notifications")}
              className="text-[11px] text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {recentNotifications.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No notifications yet
            </p>
          ) : (
            <div className="space-y-2">
              {recentNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start gap-2 rounded-lg px-3 py-2 ${n.is_read ? "bg-muted/20" : "bg-muted/50"}`}
                >
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${notifDot[n.type] || "bg-muted"}`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground truncate">
                      {n.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {n.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {activeModal === "account" && (
        <Modal
          onClose={() => setActiveModal(null)}
          title="Add Checking Account"
        >
          <div className="space-y-4">
            <InputField
              label="Bank Name"
              value={accountForm.bank_name}
              onChange={(e) =>
                setAccountForm((p) => ({ ...p, bank_name: e.target.value }))
              }
              placeholder="e.g. Deutsche Bank"
            />
            <InputField
              label="Account Name"
              value={accountForm.account_name}
              onChange={(e) =>
                setAccountForm((p) => ({ ...p, account_name: e.target.value }))
              }
              placeholder="e.g. Main Account"
            />
            <InputField
              label="Current Balance"
              type="number"
              value={accountForm.balance}
              onChange={(e) =>
                setAccountForm((p) => ({ ...p, balance: e.target.value }))
              }
              placeholder="e.g. 5000.00"
            />
            <SelectField
              label="Account Type"
              value={accountForm.account_type}
              onChange={(e) =>
                setAccountForm((p) => ({ ...p, account_type: e.target.value }))
              }
            >
              <option value="checking">Checking</option>
              <option value="current">Current</option>
              <option value="business">Business</option>
              <option value="joint">Joint</option>
            </SelectField>
            <SelectField
              label="Currency"
              value={accountForm.currency}
              onChange={(e) =>
                setAccountForm((p) => ({ ...p, currency: e.target.value }))
              }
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
            </SelectField>
            <InputField
              label="Notes (optional)"
              value={accountForm.notes}
              onChange={(e) =>
                setAccountForm((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="Optional notes"
            />
            <button
              onClick={handleAddAccount}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Account"}
            </button>
          </div>
        </Modal>
      )}

      {activeModal === "savings" && (
        <Modal onClose={() => setActiveModal(null)} title="Add Savings Account">
          <div className="space-y-4">
            <SelectField
              label="Linked Checking Account *"
              value={savingsForm.linked_account_id}
              onChange={(e) => {
                const acc = checkingAccounts.find(
                  (a) => a.id === e.target.value,
                );
                setSavingsForm((p) => ({
                  ...p,
                  linked_account_id: e.target.value,
                  bank_name: acc ? acc.bank_name : p.bank_name,
                  currency: acc ? acc.currency : p.currency,
                }));
              }}
            >
              <option value="">Select checking account</option>
              {checkingAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bank_name} — {acc.account_name} (
                  {formatWithCurrency(acc.balance, acc.currency || "USD")})
                </option>
              ))}
            </SelectField>
            {linkedSavingsAcc && (
              <p className="text-[11px] text-muted-foreground -mt-2">
                Available:{" "}
                {formatWithCurrency(
                  linkedSavingsAcc.balance,
                  linkedSavingsAcc.currency,
                )}
              </p>
            )}
            <InputField
              label="Account Name"
              value={savingsForm.account_name}
              onChange={(e) =>
                setSavingsForm((p) => ({ ...p, account_name: e.target.value }))
              }
              placeholder="e.g. Emergency Fund"
            />
            <InputField
              label="Bank Name"
              value={savingsForm.bank_name}
              onChange={(e) =>
                setSavingsForm((p) => ({ ...p, bank_name: e.target.value }))
              }
              placeholder="e.g. Deutsche Bank"
            />
            <InputField
              label="Amount to Save"
              type="number"
              value={savingsForm.balance}
              onChange={(e) =>
                setSavingsForm((p) => ({ ...p, balance: e.target.value }))
              }
              placeholder="e.g. 10000.00"
            />
            <InputField
              label="Interest Rate (%)"
              type="number"
              value={savingsForm.interest_rate}
              onChange={(e) =>
                setSavingsForm((p) => ({ ...p, interest_rate: e.target.value }))
              }
              placeholder="e.g. 3.5"
            />
            <InputField
              label="Start Date"
              type="date"
              value={savingsForm.start_date}
              onChange={(e) =>
                setSavingsForm((p) => ({ ...p, start_date: e.target.value }))
              }
              placeholder=""
            />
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
                      setSavingsForm((p) => ({
                        ...p,
                        lock_period: period.value,
                      }))
                    }
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${savingsForm.lock_period === period.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted text-foreground hover:bg-accent"}`}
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
            {savingsLockEndPreview && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
                <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <p className="text-xs text-amber-500">
                  Locked until{" "}
                  <span className="font-semibold">
                    {formatDate(savingsLockEndPreview)}
                  </span>
                </p>
              </div>
            )}
            <SelectField
              label="Currency"
              value={savingsForm.currency}
              onChange={(e) =>
                setSavingsForm((p) => ({ ...p, currency: e.target.value }))
              }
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
            </SelectField>
            <button
              onClick={handleAddSavings}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create Savings Account"}
            </button>
          </div>
        </Modal>
      )}

      {activeModal === "stock" && (
        <Modal onClose={() => setActiveModal(null)} title="Add Stock">
          <div className="space-y-4">
            <InputField
              label="Ticker Symbol"
              value={stockForm.ticker}
              onChange={(e) =>
                setStockForm((p) => ({ ...p, ticker: e.target.value }))
              }
              placeholder="e.g. AAPL"
            />
            <InputField
              label="Company Name"
              value={stockForm.company_name}
              onChange={(e) =>
                setStockForm((p) => ({ ...p, company_name: e.target.value }))
              }
              placeholder="e.g. Apple Inc."
            />
            <InputField
              label="Number of Shares"
              type="number"
              value={stockForm.shares}
              onChange={(e) =>
                setStockForm((p) => ({ ...p, shares: e.target.value }))
              }
              placeholder="e.g. 10"
            />
            <InputField
              label="Average Buy Price"
              type="number"
              value={stockForm.avg_buy_price}
              onChange={(e) =>
                setStockForm((p) => ({ ...p, avg_buy_price: e.target.value }))
              }
              placeholder="e.g. 150.00"
            />
            <SelectField
              label="Currency"
              value={stockForm.currency}
              onChange={(e) =>
                setStockForm((p) => ({ ...p, currency: e.target.value }))
              }
            >
              <option value="USD">USD — US Dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GBP">GBP — British Pound</option>
            </SelectField>
            <button
              onClick={handleAddStock}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Stock"}
            </button>
          </div>
        </Modal>
      )}

      {activeModal === "crypto" && (
        <Modal onClose={() => setActiveModal(null)} title="Add Crypto">
          <div className="space-y-4">
            <InputField
              label="Coin ID (CoinGecko)"
              value={cryptoForm.coin_id}
              onChange={(e) =>
                setCryptoForm((p) => ({ ...p, coin_id: e.target.value }))
              }
              placeholder="e.g. bitcoin"
            />
            <InputField
              label="Symbol"
              value={cryptoForm.symbol}
              onChange={(e) =>
                setCryptoForm((p) => ({ ...p, symbol: e.target.value }))
              }
              placeholder="e.g. BTC"
            />
            <InputField
              label="Coin Name"
              value={cryptoForm.coin_name}
              onChange={(e) =>
                setCryptoForm((p) => ({ ...p, coin_name: e.target.value }))
              }
              placeholder="e.g. Bitcoin"
            />
            <InputField
              label="Amount"
              type="number"
              value={cryptoForm.amount}
              onChange={(e) =>
                setCryptoForm((p) => ({ ...p, amount: e.target.value }))
              }
              placeholder="e.g. 0.5"
            />
            <InputField
              label="Average Buy Price (USD)"
              type="number"
              value={cryptoForm.avg_buy_price}
              onChange={(e) =>
                setCryptoForm((p) => ({ ...p, avg_buy_price: e.target.value }))
              }
              placeholder="e.g. 45000.00"
            />
            <button
              onClick={handleAddCrypto}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Crypto"}
            </button>
          </div>
        </Modal>
      )}

      {activeModal === "transfer" && (
        <Modal onClose={() => setActiveModal(null)} title="Transfer Money">
          <div className="space-y-4">
            <SelectField
              label="From Account"
              value={transferForm.from_account_id}
              onChange={(e) =>
                setTransferForm((p) => ({
                  ...p,
                  from_account_id: e.target.value,
                }))
              }
            >
              <option value="">Select source account</option>
              {checkingAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bank_name} — {acc.account_name} (
                  {formatWithCurrency(acc.balance, acc.currency || "USD")})
                </option>
              ))}
            </SelectField>
            <SelectField
              label="To Account"
              value={transferForm.to_account_id}
              onChange={(e) =>
                setTransferForm((p) => ({
                  ...p,
                  to_account_id: e.target.value,
                }))
              }
            >
              <option value="">Select destination account</option>
              {checkingAccounts
                .filter((a) => a.id !== transferForm.from_account_id)
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.bank_name} — {acc.account_name} (
                    {formatWithCurrency(acc.balance, acc.currency || "USD")})
                  </option>
                ))}
            </SelectField>
            <InputField
              label={`Amount${fromAcc ? ` (${fromAcc.currency})` : ""}`}
              type="number"
              value={transferForm.amount}
              onChange={(e) =>
                setTransferForm((p) => ({ ...p, amount: e.target.value }))
              }
              placeholder="e.g. 500.00"
            />
            {fromAcc &&
              toAcc &&
              fromAcc.currency !== toAcc.currency &&
              transferAmount > 0 && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Currency conversion
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {formatWithCurrency(transferAmount, fromAcc.currency)}{" "}
                    {"->"}{" "}
                    {formatWithCurrency(convertedPreview, toAcc.currency)}
                  </p>
                </div>
              )}
            {fromAcc &&
              transferAmount > 0 &&
              transferAmount > fromAcc.balance && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5">
                  <p className="text-xs text-destructive">
                    Insufficient balance. Available:{" "}
                    {formatWithCurrency(fromAcc.balance, fromAcc.currency)}
                  </p>
                </div>
              )}
            <InputField
              label="Note (optional)"
              value={transferForm.note}
              onChange={(e) =>
                setTransferForm((p) => ({ ...p, note: e.target.value }))
              }
              placeholder="e.g. Rent payment"
            />
            <button
              onClick={handleTransfer}
              disabled={
                saving ||
                !transferForm.from_account_id ||
                !transferForm.to_account_id ||
                !transferForm.amount ||
                (fromAcc ? transferAmount > fromAcc.balance : false)
              }
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Transferring…" : "Confirm Transfer"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
