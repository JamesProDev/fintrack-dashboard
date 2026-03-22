import { useState, useEffect, useCallback } from "react";
import { Plus, TrendingUp, Search, Pencil, Trash2, X } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId, authFetch } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { SkeletonCard } from "@/components/SkeletonCard";
import { EmptyState } from "@/components/EmptyState";
import { notify } from "@/lib/notifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { StockHolding } from "@/types/database";
import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL || "";

export default function Stocks() {
  const [stocks, setStocks] = useState<StockHolding[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addModal, setAddModal] = useState(false);
  const [editModal, setEditModal] = useState<StockHolding | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    ticker: "",
    company_name: "",
    shares: "",
    avg_buy_price: "",
    currency: "USD",
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  const fetchStocks = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("stock_holdings")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("added_at", { ascending: false });
    if (error) {
      toast.error("Failed to load stocks: " + error.message);
      setLoading(false);
      return;
    }
    const holdings = (data || []) as StockHolding[];
    if (holdings.length > 0) {
      try {
        const res = await authFetch(`${API_URL}/api/stocks/prices`);
        if (res.ok) {
          const prices = (await res.json()) as {
            ticker: string;
            current_price: number;
          }[];
          prices.forEach((p) => {
            const holding = holdings.find((h) => h.ticker === p.ticker);
            if (holding && p.current_price)
              holding.current_price = p.current_price;
          });
        }
      } catch (_) {
        // prices unavailable, keep avg_buy_price
      }
    }
    setStocks(holdings);
    setLoading(false);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchStocks();
    }, [fetchStocks]),
  );

  useEffect(() => {
    fetchStocks();
  }, [fetchStocks]);

  const filteredStocks = stocks.filter(
    (s) =>
      !search ||
      s.ticker.toLowerCase().includes(search.toLowerCase()) ||
      (s.company_name || "").toLowerCase().includes(search.toLowerCase()),
  );

  const totalValue = stocks.reduce(
    (sum, s) => sum + (s.current_price || s.avg_buy_price) * s.shares,
    0,
  );
  const totalCost = stocks.reduce(
    (sum, s) => sum + s.avg_buy_price * s.shares,
    0,
  );
  const totalPL = totalValue - totalCost;
  const totalPLPct = totalCost > 0 ? (totalPL / totalCost) * 100 : 0;

  const handleAdd = async () => {
    if (!userId || !workspaceId) return;
    if (!form.ticker) {
      toast.error("Please enter a ticker symbol");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("stock_holdings").insert({
      user_id: userId,
      workspace_id: workspaceId,
      ticker: form.ticker.toUpperCase(),
      company_name: form.company_name,
      shares: parseFloat(form.shares) || 0,
      avg_buy_price: parseFloat(form.avg_buy_price) || 0,
      currency: form.currency,
      is_active: true,
    });
    if (error) {
      toast.error("Failed to add stock: " + error.message);
    } else {
      toast.success("Stock added");
      notify.stockAdded(
        form.ticker.toUpperCase(),
        parseFloat(form.shares) || 0,
      );
      fetchStocks();
      setAddModal(false);
      setForm({
        ticker: "",
        company_name: "",
        shares: "",
        avg_buy_price: "",
        currency: "USD",
      });
    }
    setSaving(false);
  };

  const handleEdit = async () => {
    if (!editModal) return;
    setSaving(true);
    const { error } = await supabase
      .from("stock_holdings")
      .update({
        ticker: form.ticker.toUpperCase() || editModal.ticker,
        company_name: form.company_name || editModal.company_name,
        shares: parseFloat(form.shares) || editModal.shares,
        avg_buy_price:
          parseFloat(form.avg_buy_price) || editModal.avg_buy_price,
        currency: form.currency,
      })
      .eq("id", editModal.id);
    if (error) {
      toast.error("Failed to update stock: " + error.message);
    } else {
      toast.success("Stock updated");
      notify.stockUpdated(form.ticker.toUpperCase() || editModal.ticker);
      fetchStocks();
      setEditModal(null);
      setForm({
        ticker: "",
        company_name: "",
        shares: "",
        avg_buy_price: "",
        currency: "USD",
      });
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    const stock = stocks.find((s) => s.id === id);
    const { error } = await supabase
      .from("stock_holdings")
      .update({ is_active: false })
      .eq("id", id);
    if (error) {
      toast.error("Failed to remove stock: " + error.message);
    } else {
      toast.success("Stock removed");
      notify.stockDeleted(stock?.ticker || "Stock");
      fetchStocks();
    }
    setDeleteConfirm(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Stock Portfolio
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Total value:{" "}
            <span className="text-lg font-semibold text-primary">
              {formatCurrency(totalValue)}
            </span>
            <span
              className={`ml-2 text-xs font-medium ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}
            >
              {totalPL >= 0 ? "+" : ""}
              {formatCurrency(totalPL)} ({formatPercent(totalPLPct)})
            </span>
          </p>
        </div>
        <button
          onClick={() => setAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> Add Stock
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : stocks.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No stock holdings yet"
          description="Add your first stock to start tracking"
          action={
            <button
              onClick={() => setAddModal(true)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Add Stock
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stocks.map((s) => {
            const price = s.current_price || s.avg_buy_price;
            const currentVal = price * s.shares;
            const costBasis = s.avg_buy_price * s.shares;
            const pl = currentVal - costBasis;
            const plPct = costBasis > 0 ? (pl / costBasis) * 100 : 0;
            const isPositive = pl >= 0;
            return (
              <div
                key={s.id}
                className="rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-lg font-bold tracking-tight text-foreground">
                      {s.ticker}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {s.company_name}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${isPositive ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}
                  >
                    {formatPercent(plPct)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Shares</p>
                    <p className="font-medium text-foreground">{s.shares}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Avg Buy</p>
                    <p className="font-medium text-foreground">
                      {formatCurrency(s.avg_buy_price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Current</p>
                    <p className="font-medium text-foreground">
                      {formatCurrency(price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Value</p>
                    <p className="font-medium text-foreground">
                      {formatCurrency(currentVal)}
                    </p>
                  </div>
                </div>
                <p
                  className={`mt-3 text-sm font-semibold ${isPositive ? "text-primary" : "text-destructive"}`}
                >
                  {isPositive ? "+" : ""}
                  {formatCurrency(pl)}
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => {
                      setEditModal(s);
                      setForm({
                        ticker: s.ticker,
                        company_name: s.company_name || "",
                        shares: s.shares.toString(),
                        avg_buy_price: s.avg_buy_price.toString(),
                        currency: s.currency || "USD",
                      });
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-muted py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(s.id)}
                    className="flex items-center justify-center rounded-md bg-muted px-3 py-2 text-xs text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && stocks.length > 0 && (
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              All Holdings
            </h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="rounded-md bg-muted py-1.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Ticker",
                    "Company",
                    "Shares",
                    "Avg Buy",
                    "Current",
                    "Value",
                    "P&L",
                    "P&L %",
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
                {filteredStocks.map((s) => {
                  const price = s.current_price || s.avg_buy_price;
                  const val = price * s.shares;
                  const cost = s.avg_buy_price * s.shares;
                  const pl = val - cost;
                  const plPct = cost > 0 ? (pl / cost) * 100 : 0;
                  return (
                    <tr
                      key={s.id}
                      className="border-b border-border/50 transition-colors hover:bg-accent/30"
                    >
                      <td className="py-2.5 pr-4 text-xs font-bold text-foreground">
                        {s.ticker}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {s.company_name}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {s.shares}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatCurrency(s.avg_buy_price)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatCurrency(price)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatCurrency(val)}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-medium ${pl >= 0 ? "text-primary" : "text-destructive"}`}
                      >
                        {pl >= 0 ? "+" : ""}
                        {formatCurrency(pl)}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-medium ${pl >= 0 ? "text-primary" : "text-destructive"}`}
                      >
                        {formatPercent(plPct)}
                      </td>
                      <td className="py-2.5 text-xs">
                        <div className="flex gap-1">
                          <button
                            onClick={() => {
                              setEditModal(s);
                              setForm({
                                ticker: s.ticker,
                                company_name: s.company_name || "",
                                shares: s.shares.toString(),
                                avg_buy_price: s.avg_buy_price.toString(),
                                currency: s.currency || "USD",
                              });
                            }}
                            className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(s.id)}
                            className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <td
                    colSpan={5}
                    className="py-2.5 pr-4 text-xs font-medium text-foreground"
                  >
                    Total
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-bold text-foreground">
                    {formatCurrency(totalValue)}
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-xs font-bold ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}
                  >
                    {totalPL >= 0 ? "+" : ""}
                    {formatCurrency(totalPL)}
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-xs font-bold ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}
                  >
                    {formatPercent(totalPLPct)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {(addModal || editModal) && (
        <Modal
          onClose={() => {
            setAddModal(false);
            setEditModal(null);
          }}
          title={editModal ? "Edit Stock" : "Add Stock"}
        >
          <div className="space-y-4">
            {(
              [
                {
                  label: "Ticker Symbol",
                  key: "ticker",
                  type: "text",
                  placeholder: "e.g. AAPL",
                },
                {
                  label: "Company Name",
                  key: "company_name",
                  type: "text",
                  placeholder: "e.g. Apple Inc.",
                },
                {
                  label: "Number of Shares",
                  key: "shares",
                  type: "number",
                  placeholder: "e.g. 10",
                },
                {
                  label: "Average Buy Price",
                  key: "avg_buy_price",
                  type: "number",
                  placeholder: "e.g. 150.00",
                },
              ] as {
                label: string;
                key: keyof typeof form;
                type: string;
                placeholder: string;
              }[]
            ).map((field) => (
              <div key={field.key}>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  {field.label}
                </label>
                <input
                  type={field.type}
                  value={form[field.key]}
                  placeholder={field.placeholder}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, [field.key]: e.target.value }))
                  }
                  className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            ))}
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
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="GBP">GBP — British Pound</option>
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
            <button
              onClick={editModal ? handleEdit : handleAdd}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Saving…" : editModal ? "Save Changes" : "Add Stock"}
            </button>
          </div>
        </Modal>
      )}

      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Remove Stock">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to remove this holding?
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
              Remove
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
