import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Bitcoin,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { SkeletonCard } from "@/components/SkeletonCard";
import { EmptyState } from "@/components/EmptyState";
import { notify } from "@/lib/notifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { CryptoHolding } from "@/types/database";
import { toast } from "sonner";

const POPULAR_COINS = [
  { id: "bitcoin", name: "Bitcoin", symbol: "BTC" },
  { id: "ethereum", name: "Ethereum", symbol: "ETH" },
  { id: "solana", name: "Solana", symbol: "SOL" },
  { id: "binancecoin", name: "BNB", symbol: "BNB" },
  { id: "ripple", name: "XRP", symbol: "XRP" },
  { id: "cardano", name: "Cardano", symbol: "ADA" },
  { id: "dogecoin", name: "Dogecoin", symbol: "DOGE" },
  { id: "avalanche-2", name: "Avalanche", symbol: "AVAX" },
  { id: "chainlink", name: "Chainlink", symbol: "LINK" },
  { id: "polkadot", name: "Polkadot", symbol: "DOT" },
  { id: "uniswap", name: "Uniswap", symbol: "UNI" },
  { id: "litecoin", name: "Litecoin", symbol: "LTC" },
];

interface CoinPrice {
  usd: number;
  usd_24h_change: number;
  usd_market_cap: number;
}

function formatCrypto(amount: number): string {
  if (amount >= 1000)
    return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (amount >= 1) return `$${amount.toFixed(4)}`;
  return `$${amount.toFixed(8)}`;
}

function formatPercent(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

export default function Crypto() {
  const [holdings, setHoldings] = useState<CryptoHolding[]>([]);
  const [prices, setPrices] = useState<Record<string, CoinPrice>>({});
  const [loading, setLoading] = useState(true);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [addModal, setAddModal] = useState(false);
  const [editModal, setEditModal] = useState<CryptoHolding | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    coin_id: "",
    coin_name: "",
    symbol: "",
    amount: "",
    avg_buy_price: "",
    currency: "USD",
  });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  const fetchHoldings = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("crypto_holdings")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true)
      .order("added_at", { ascending: false });
    if (error) toast.error("Failed to load crypto holdings");
    else setHoldings((data || []) as CryptoHolding[]);
    setLoading(false);
  }, [workspaceId]);

  const fetchPrices = useCallback(async (holdingsData: CryptoHolding[]) => {
    if (holdingsData.length === 0) return;
    setPricesLoading(true);
    try {
      const ids = holdingsData.map((h) => h.coin_id).join(",");
      const res = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_market_cap=true`,
      );
      if (res.ok) {
        const data = (await res.json()) as Record<string, CoinPrice>;
        setPrices(data);
      }
    } catch (_) {
      toast.error("Could not fetch live prices");
    }
    setPricesLoading(false);
  }, []);

  useRealtimeSync(
    useCallback(() => {
      fetchHoldings();
    }, [fetchHoldings]),
  );

  useEffect(() => {
    fetchHoldings();
  }, [fetchHoldings]);
  useEffect(() => {
    if (holdings.length > 0) fetchPrices(holdings);
  }, [holdings, fetchPrices]);

  const totalValue = holdings.reduce(
    (sum, h) => sum + (prices[h.coin_id]?.usd || h.avg_buy_price) * h.amount,
    0,
  );
  const totalCost = holdings.reduce(
    (sum, h) => sum + h.avg_buy_price * h.amount,
    0,
  );
  const totalPL = totalValue - totalCost;
  const totalPLPct = totalCost > 0 ? (totalPL / totalCost) * 100 : 0;

  const filteredHoldings = holdings.filter(
    (h) =>
      !search ||
      h.symbol.toLowerCase().includes(search.toLowerCase()) ||
      h.coin_name.toLowerCase().includes(search.toLowerCase()),
  );

  const handleAdd = async () => {
    if (!userId || !workspaceId) return;
    if (!form.coin_id || !form.coin_name || !form.symbol) {
      toast.error("Please fill in all coin details");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("crypto_holdings").insert({
      user_id: userId,
      workspace_id: workspaceId,
      coin_id: form.coin_id.toLowerCase(),
      coin_name: form.coin_name,
      symbol: form.symbol.toUpperCase(),
      amount: parseFloat(form.amount) || 0,
      avg_buy_price: parseFloat(form.avg_buy_price) || 0,
      currency: form.currency,
      is_active: true,
    });
    if (error) {
      toast.error("Failed to add holding: " + error.message);
    } else {
      toast.success(`${form.symbol.toUpperCase()} added to portfolio`);
      notify.cryptoAdded(
        form.symbol.toUpperCase(),
        parseFloat(form.amount) || 0,
      );
      setAddModal(false);
      setForm({
        coin_id: "",
        coin_name: "",
        symbol: "",
        amount: "",
        avg_buy_price: "",
        currency: "USD",
      });
      fetchHoldings();
    }
    setSaving(false);
  };

  const handleEdit = async () => {
    if (!editModal) return;
    setSaving(true);
    const { error } = await supabase
      .from("crypto_holdings")
      .update({
        amount: parseFloat(form.amount) || editModal.amount,
        avg_buy_price:
          parseFloat(form.avg_buy_price) || editModal.avg_buy_price,
      })
      .eq("id", editModal.id);
    if (error) {
      toast.error("Failed to update holding");
    } else {
      toast.success(`${editModal.symbol} updated`);
      notify.cryptoUpdated(editModal.symbol);
      fetchHoldings();
      setEditModal(null);
      setForm({
        coin_id: "",
        coin_name: "",
        symbol: "",
        amount: "",
        avg_buy_price: "",
        currency: "USD",
      });
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    const holding = holdings.find((h) => h.id === id);
    const { error } = await supabase
      .from("crypto_holdings")
      .update({ is_active: false })
      .eq("id", id);
    if (error) {
      toast.error("Failed to remove holding");
    } else {
      toast.success(`${holding?.symbol} removed`);
      notify.cryptoDeleted(holding?.symbol || "Crypto");
      fetchHoldings();
    }
    setDeleteConfirm(null);
  };

  const selectPopularCoin = (coin: (typeof POPULAR_COINS)[0]) => {
    setForm((p) => ({
      ...p,
      coin_id: coin.id,
      coin_name: coin.name,
      symbol: coin.symbol,
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Crypto Portfolio
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Total value:{" "}
            <span className="text-lg font-semibold text-primary">
              $
              {totalValue.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <span
              className={`ml-2 text-xs font-medium ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}
            >
              {totalPL >= 0 ? "+" : ""}$
              {Math.abs(totalPL).toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{" "}
              ({formatPercent(totalPLPct)})
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => fetchPrices(holdings)}
            disabled={pricesLoading}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${pricesLoading ? "animate-spin" : ""}`}
            />{" "}
            Refresh
          </button>
          <button
            onClick={() => setAddModal(true)}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> Add Coin
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : holdings.length === 0 ? (
        <EmptyState
          icon={Bitcoin}
          title="No crypto holdings yet"
          description="Add your first coin to start tracking"
          action={
            <button
              onClick={() => setAddModal(true)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Add Coin
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {holdings.map((h) => {
            const price = prices[h.coin_id]?.usd || h.avg_buy_price;
            const change24h = prices[h.coin_id]?.usd_24h_change || 0;
            const currentVal = price * h.amount;
            const costBasis = h.avg_buy_price * h.amount;
            const pl = currentVal - costBasis;
            const plPct = costBasis > 0 ? (pl / costBasis) * 100 : 0;
            const isPositive = pl >= 0;
            const isUp24h = change24h >= 0;
            return (
              <div
                key={h.id}
                className="rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/10 text-sm font-bold text-amber-500">
                      {h.symbol.slice(0, 2)}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        {h.symbol}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {h.coin_name}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${isUp24h ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}
                  >
                    {formatPercent(change24h)} 24h
                  </span>
                </div>
                <div className="mt-4">
                  <p className="text-2xl font-semibold tracking-tight text-foreground">
                    $
                    {currentVal.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {h.amount} {h.symbol} @ {formatCrypto(price)}
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Avg Buy</p>
                    <p className="font-medium text-foreground">
                      {formatCrypto(h.avg_buy_price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Current</p>
                    <p className="font-medium text-foreground">
                      {formatCrypto(price)}
                    </p>
                  </div>
                </div>
                <p
                  className={`mt-3 text-sm font-semibold ${isPositive ? "text-primary" : "text-destructive"}`}
                >
                  {isPositive ? "+" : ""}${Math.abs(pl).toFixed(2)} (
                  {formatPercent(plPct)})
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => {
                      setEditModal(h);
                      setForm({
                        coin_id: h.coin_id,
                        coin_name: h.coin_name,
                        symbol: h.symbol,
                        amount: h.amount.toString(),
                        avg_buy_price: h.avg_buy_price.toString(),
                        currency: h.currency || "USD",
                      });
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-muted py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(h.id)}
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

      {!loading && holdings.length > 0 && (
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
                    "Coin",
                    "Amount",
                    "Avg Buy",
                    "Current Price",
                    "Value",
                    "P&L",
                    "P&L %",
                    "24h",
                    "Added",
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
                {filteredHoldings.map((h) => {
                  const price = prices[h.coin_id]?.usd || h.avg_buy_price;
                  const change24h = prices[h.coin_id]?.usd_24h_change || 0;
                  const val = price * h.amount;
                  const cost = h.avg_buy_price * h.amount;
                  const pl = val - cost;
                  const plPct = cost > 0 ? (pl / cost) * 100 : 0;
                  return (
                    <tr
                      key={h.id}
                      className="border-b border-border/50 transition-colors hover:bg-accent/30"
                    >
                      <td className="py-2.5 pr-4">
                        <p className="text-xs font-bold text-foreground">
                          {h.symbol}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {h.coin_name}
                        </p>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {h.amount}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatCrypto(h.avg_buy_price)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        {formatCrypto(price)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-foreground">
                        $
                        {val.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-medium ${pl >= 0 ? "text-primary" : "text-destructive"}`}
                      >
                        {pl >= 0 ? "+" : ""}${Math.abs(pl).toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-medium ${pl >= 0 ? "text-primary" : "text-destructive"}`}
                      >
                        {formatPercent(plPct)}
                      </td>
                      <td
                        className={`py-2.5 pr-4 text-xs font-medium ${change24h >= 0 ? "text-primary" : "text-destructive"}`}
                      >
                        {formatPercent(change24h)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {formatDate(h.added_at || "")}
                      </td>
                      <td className="py-2.5 text-xs">
                        <div className="flex gap-1">
                          <button
                            onClick={() => {
                              setEditModal(h);
                              setForm({
                                coin_id: h.coin_id,
                                coin_name: h.coin_name,
                                symbol: h.symbol,
                                amount: h.amount.toString(),
                                avg_buy_price: h.avg_buy_price.toString(),
                                currency: h.currency || "USD",
                              });
                            }}
                            className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(h.id)}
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
                    colSpan={4}
                    className="py-2.5 pr-4 text-xs font-medium text-foreground"
                  >
                    Total
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-bold text-foreground">
                    $
                    {totalValue.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-xs font-bold ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}
                  >
                    {totalPL >= 0 ? "+" : ""}${Math.abs(totalPL).toFixed(2)}
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-xs font-bold ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}
                  >
                    {formatPercent(totalPLPct)}
                  </td>
                  <td colSpan={3} />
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
          title={editModal ? `Edit ${editModal.symbol}` : "Add Crypto"}
        >
          <div className="space-y-3">
            {!editModal && (
              <>
                <div>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Quick select
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_COINS.map((coin) => (
                      <button
                        key={coin.id}
                        onClick={() => selectPopularCoin(coin)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${form.coin_id === coin.id ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-accent"}`}
                      >
                        {coin.symbol}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Coin ID
                    </label>
                    <input
                      value={form.coin_id}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          coin_id: e.target.value.toLowerCase(),
                        }))
                      }
                      placeholder="bitcoin"
                      className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Symbol
                    </label>
                    <input
                      value={form.symbol}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          symbol: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="BTC"
                      className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Name
                    </label>
                    <input
                      value={form.coin_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, coin_name: e.target.value }))
                      }
                      placeholder="Bitcoin"
                      className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              </>
            )}
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Amount
              </label>
              <input
                type="number"
                step="any"
                value={form.amount}
                onChange={(e) =>
                  setForm((p) => ({ ...p, amount: e.target.value }))
                }
                placeholder="e.g. 0.5"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Average Buy Price (USD)
              </label>
              <input
                type="number"
                step="any"
                value={form.avg_buy_price}
                onChange={(e) =>
                  setForm((p) => ({ ...p, avg_buy_price: e.target.value }))
                }
                placeholder="e.g. 45000"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={editModal ? handleEdit : handleAdd}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {saving
                ? "Saving…"
                : editModal
                  ? "Save Changes"
                  : "Add to Portfolio"}
            </button>
          </div>
        </Modal>
      )}

      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Remove Holding">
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
