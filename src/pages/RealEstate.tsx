import { useState, useEffect, useCallback } from "react";
import { Plus, Building2, X, TrendingUp, Wallet, Calendar } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useNavigate } from "react-router-dom";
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

async function fetchExchangeRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    const data = await res.json();
    return data.rates || {};
  } catch (_) {
    return { EUR: 0.92, GBP: 0.79, USD: 1, AED: 3.67, SAR: 3.75 };
  }
}

interface Unit {
  id: string;
  name: string;
  price: number;
  purchase_date: string | null;
  monthly_payment: number;
  currency: string;
  notes: string | null;
  created_at: string;
  total_paid: number;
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

export default function RealEstate() {
  const navigate = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    AED: 3.67,
    EUR: 0.92,
  });
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    price: "",
    purchase_date: "",
    monthly_payment: "",
    currency: "AED",
    notes: "",
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  const fetchUnits = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data: unitsData, error } = await supabase
      .from("real_estate_units")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true });
    if (error) {
      toast.error("Failed to load units");
      setLoading(false);
      return;
    }
    const unitsWithPayments = await Promise.all(
      (unitsData || []).map(async (unit) => {
        const { data: payments } = await supabase
          .from("real_estate_payments")
          .select("amount")
          .eq("unit_id", unit.id);
        const total_paid = (payments || []).reduce(
          (sum, p) => sum + Number(p.amount),
          0,
        );
        return { ...unit, total_paid };
      }),
    );
    setUnits(unitsWithPayments);
    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchUnits();
    }, [fetchUnits]),
  );

  useEffect(() => {
    fetchUnits();
    fetchExchangeRates().then(setRates);
  }, [fetchUnits]);

  const handleAdd = async () => {
    if (!userId || !workspaceId) return;
    if (!form.name.trim()) {
      toast.error("Please enter a unit name");
      return;
    }
    if (!form.price || parseFloat(form.price) <= 0) {
      toast.error("Please enter a valid price");
      return;
    }
    if (!form.monthly_payment || parseFloat(form.monthly_payment) <= 0) {
      toast.error("Please enter a monthly payment amount");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("real_estate_units").insert({
      workspace_id: workspaceId,
      user_id: userId,
      name: form.name.trim(),
      price: parseFloat(form.price),
      purchase_date: form.purchase_date || null,
      monthly_payment: parseFloat(form.monthly_payment),
      currency: form.currency,
      notes: form.notes.trim() || null,
    });
    if (error) {
      toast.error("Failed to add unit: " + error.message);
    } else {
      toast.success("Unit added");
      setAddModal(false);
      setForm({
        name: "",
        price: "",
        purchase_date: "",
        monthly_payment: "",
        currency: "AED",
        notes: "",
      });
      fetchUnits();
    }
    setSaving(false);
  };

  // Convert any currency to USD
  const toUSD = (amount: number, currency: string) => {
    const rate = rates[currency] || 1;
    return amount / rate;
  };

  const totalInvestedUSD = units.reduce(
    (sum, u) => sum + toUSD(u.price, u.currency),
    0,
  );
  const totalPaidUSD = units.reduce(
    (sum, u) => sum + toUSD(u.total_paid, u.currency),
    0,
  );
  const totalRemainingUSD = totalInvestedUSD - totalPaidUSD;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Real Estate
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {units.length} unit{units.length !== 1 ? "s" : ""}
          </p>
        </div>
        <button
          onClick={() => setAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> Add Unit
        </button>
      </div>

      {/* Summary Banner */}
      {units.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-lg bg-card p-5 shadow-stroke">
            <div className="flex items-center gap-2 mb-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10">
                <Building2 className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="text-xs text-muted-foreground">
                Total Portfolio Value
              </p>
            </div>
            <p className="text-2xl font-bold text-foreground">
              $
              {totalInvestedUSD.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              USD equivalent
            </p>
          </div>
          <div className="rounded-lg bg-card p-5 shadow-stroke">
            <div className="flex items-center gap-2 mb-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                <TrendingUp className="h-4 w-4 text-primary" />
              </div>
              <p className="text-xs text-muted-foreground">Total Paid</p>
            </div>
            <p className="text-2xl font-bold text-primary">
              $
              {totalPaidUSD.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              USD equivalent
            </p>
          </div>
          <div className="rounded-lg bg-card p-5 shadow-stroke">
            <div className="flex items-center gap-2 mb-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
                <Wallet className="h-4 w-4 text-amber-500" />
              </div>
              <p className="text-xs text-muted-foreground">Total Remaining</p>
            </div>
            <p className="text-2xl font-bold text-amber-500">
              $
              {totalRemainingUSD.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              USD equivalent
            </p>
          </div>
        </div>
      )}

      {/* Units Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : units.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-border py-16">
          <Building2 className="h-10 w-10 text-muted-foreground" />
          <p className="mt-3 text-sm text-foreground">
            No real estate units yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add your first unit to start tracking
          </p>
          <button
            onClick={() => setAddModal(true)}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Add Unit
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {units.map((unit) => {
            const paidPct =
              unit.price > 0
                ? Math.min((unit.total_paid / unit.price) * 100, 100)
                : 0;
            const remaining = Math.max(unit.price - unit.total_paid, 0);
            const monthsLeft =
              unit.monthly_payment > 0
                ? Math.ceil(remaining / unit.monthly_payment)
                : 0;
            const usdPrice = toUSD(unit.price, unit.currency);
            const usdPaid = toUSD(unit.total_paid, unit.currency);
            const usdRemaining = toUSD(remaining, unit.currency);
            return (
              <button
                key={unit.id}
                onClick={() => navigate(`/real-estate/${unit.id}`)}
                className="rounded-lg bg-card p-5 shadow-stroke text-left transition-all hover:shadow-elevation hover:bg-accent/10"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10">
                      <Building2 className="h-4 w-4 text-indigo-400" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {unit.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {unit.currency}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${paidPct >= 100 ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-500"}`}
                  >
                    {paidPct.toFixed(1)}% paid
                  </span>
                </div>

                <div className="mt-4">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {formatWithCurrency(unit.price, unit.currency)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    ≈ $
                    {usdPrice.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    USD
                  </p>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-muted-foreground">
                      Progress
                    </span>
                    <span className="text-[11px] font-medium text-foreground">
                      {paidPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${paidPct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Paid</p>
                    <p className="font-semibold text-primary">
                      {formatWithCurrency(unit.total_paid, unit.currency)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      ≈ $
                      {usdPaid.toLocaleString("en-US", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })}{" "}
                      USD
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Remaining</p>
                    <p className="font-semibold text-amber-500">
                      {formatWithCurrency(remaining, unit.currency)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      ≈ $
                      {usdRemaining.toLocaleString("en-US", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })}{" "}
                      USD
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Monthly</p>
                    <p className="font-semibold text-foreground">
                      {formatWithCurrency(unit.monthly_payment, unit.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Months left</p>
                    <p className="font-semibold text-foreground">
                      {monthsLeft > 0 ? monthsLeft : "Done"}
                    </p>
                  </div>
                </div>

                {unit.purchase_date && (
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    Purchased {formatDate(unit.purchase_date)}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {addModal && (
        <Modal onClose={() => setAddModal(false)} title="Add Real Estate Unit">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Unit Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="e.g. Apartment Unit 1"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Total Price
              </label>
              <input
                type="number"
                value={form.price}
                onChange={(e) =>
                  setForm((p) => ({ ...p, price: e.target.value }))
                }
                placeholder="e.g. 250000"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Monthly Payment
              </label>
              <input
                type="number"
                value={form.monthly_payment}
                onChange={(e) =>
                  setForm((p) => ({ ...p, monthly_payment: e.target.value }))
                }
                placeholder="e.g. 5000"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Purchase Date (optional)
              </label>
              <input
                type="date"
                value={form.purchase_date}
                onChange={(e) =>
                  setForm((p) => ({ ...p, purchase_date: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Currency
              </label>
              <div className="relative">
                <select
                  value={form.currency}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, currency: e.target.value }))
                  }
                  className="w-full appearance-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="AED">AED — UAE Dirham</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="GBP">GBP — British Pound</option>
                  <option value="SAR">SAR — Saudi Riyal</option>
                  <option value="CHF">CHF — Swiss Franc</option>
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
                type="text"
                value={form.notes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, notes: e.target.value }))
                }
                placeholder="e.g. Downtown apartment"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleAdd}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Unit"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
