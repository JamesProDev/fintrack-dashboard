import { useState } from "react";
import { Plus, TrendingUp, Search, Pencil, Trash2 } from "lucide-react";
import { mockStocks } from "@/lib/mock-data";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { StockHolding } from "@/types/database";

export default function Stocks() {
  const [stocks, setStocks] = useState(mockStocks);
  const [search, setSearch] = useState("");
  const [addModal, setAddModal] = useState(false);
  const [editModal, setEditModal] = useState<StockHolding | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ ticker: "", company_name: "", shares: "", avg_buy_price: "", currency: "USD" });

  const filteredStocks = stocks.filter(
    (s) =>
      !search ||
      s.ticker.toLowerCase().includes(search.toLowerCase()) ||
      s.company_name.toLowerCase().includes(search.toLowerCase())
  );

  const totalValue = stocks.reduce((sum, s) => sum + (s.current_price || 0) * s.shares, 0);
  const totalCost = stocks.reduce((sum, s) => sum + s.avg_buy_price * s.shares, 0);
  const totalPL = totalValue - totalCost;

  const handleAdd = () => {
    const stock: StockHolding = {
      id: crypto.randomUUID(),
      user_id: "u1",
      ticker: form.ticker.toUpperCase(),
      company_name: form.company_name,
      shares: parseFloat(form.shares) || 0,
      avg_buy_price: parseFloat(form.avg_buy_price) || 0,
      currency: form.currency,
      current_price: parseFloat(form.avg_buy_price) || 0,
    };
    setStocks((prev) => [...prev, stock]);
    setAddModal(false);
    setForm({ ticker: "", company_name: "", shares: "", avg_buy_price: "", currency: "USD" });
  };

  const handleDelete = (id: string) => {
    setStocks((prev) => prev.filter((s) => s.id !== id));
    setDeleteConfirm(null);
  };

  const handleEdit = () => {
    if (!editModal) return;
    setStocks((prev) =>
      prev.map((s) =>
        s.id === editModal.id
          ? {
              ...s,
              ticker: form.ticker.toUpperCase() || s.ticker,
              company_name: form.company_name || s.company_name,
              shares: parseFloat(form.shares) || s.shares,
              avg_buy_price: parseFloat(form.avg_buy_price) || s.avg_buy_price,
            }
          : s
      )
    );
    setEditModal(null);
    setForm({ ticker: "", company_name: "", shares: "", avg_buy_price: "", currency: "USD" });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Stock Portfolio</h1>
        <button
          onClick={() => setAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> Add Stock
        </button>
      </div>

      {/* Cards */}
      {stocks.length === 0 ? (
        <div className="flex flex-col items-center py-16">
          <TrendingUp className="h-10 w-10 text-muted-foreground" />
          <p className="mt-3 text-sm text-foreground">No stock holdings yet</p>
          <p className="text-xs text-muted-foreground">Add your first stock to start tracking</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stocks.map((s) => {
            const currentVal = (s.current_price || 0) * s.shares;
            const costBasis = s.avg_buy_price * s.shares;
            const pl = currentVal - costBasis;
            const plPct = costBasis > 0 ? (pl / costBasis) * 100 : 0;
            const isPositive = pl >= 0;

            return (
              <div key={s.id} className="rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-lg font-bold tracking-tight text-foreground">{s.ticker}</p>
                    <p className="text-xs text-muted-foreground">{s.company_name}</p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      isPositive ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"
                    }`}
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
                    <p className="font-medium text-foreground">{formatCurrency(s.avg_buy_price)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Current</p>
                    <p className="font-medium text-foreground">{formatCurrency(s.current_price || 0)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Value</p>
                    <p className="font-medium text-foreground">{formatCurrency(currentVal)}</p>
                  </div>
                </div>
                <p className={`mt-3 text-sm font-semibold ${isPositive ? "text-primary" : "text-destructive"}`}>
                  {isPositive ? "+" : ""}
                  {formatCurrency(pl)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Table */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">All Holdings</h3>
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
                {["Ticker", "Company", "Shares", "Avg Buy", "Current", "Value", "P&L", "P&L %", "Actions"].map((h) => (
                  <th key={h} className="pb-2 pr-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredStocks.map((s) => {
                const val = (s.current_price || 0) * s.shares;
                const cost = s.avg_buy_price * s.shares;
                const pl = val - cost;
                const plPct = cost > 0 ? (pl / cost) * 100 : 0;
                return (
                  <tr key={s.id} className="border-b border-border/50 transition-colors hover:bg-accent/30">
                    <td className="py-2.5 pr-4 text-xs font-bold text-foreground">{s.ticker}</td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">{s.company_name}</td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">{s.shares}</td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">{formatCurrency(s.avg_buy_price)}</td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">{formatCurrency(s.current_price || 0)}</td>
                    <td className="py-2.5 pr-4 text-xs text-foreground">{formatCurrency(val)}</td>
                    <td className={`py-2.5 pr-4 text-xs font-medium ${pl >= 0 ? "text-primary" : "text-destructive"}`}>
                      {pl >= 0 ? "+" : ""}{formatCurrency(pl)}
                    </td>
                    <td className={`py-2.5 pr-4 text-xs font-medium ${pl >= 0 ? "text-primary" : "text-destructive"}`}>
                      {formatPercent(plPct)}
                    </td>
                    <td className="py-2.5 text-xs">
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditModal(s);
                            setForm({
                              ticker: s.ticker,
                              company_name: s.company_name,
                              shares: s.shares.toString(),
                              avg_buy_price: s.avg_buy_price.toString(),
                              currency: s.currency,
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
                <td colSpan={5} className="py-2.5 pr-4 text-xs font-medium text-foreground">Total</td>
                <td className="py-2.5 pr-4 text-xs font-bold text-foreground">{formatCurrency(totalValue)}</td>
                <td className={`py-2.5 pr-4 text-xs font-bold ${totalPL >= 0 ? "text-primary" : "text-destructive"}`}>
                  {totalPL >= 0 ? "+" : ""}{formatCurrency(totalPL)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {(addModal || editModal) && (
        <Modal onClose={() => { setAddModal(false); setEditModal(null); }} title={editModal ? "Edit Stock" : "Add Stock"}>
          <div className="space-y-3">
            {[
              { label: "Ticker", key: "ticker" as const, type: "text" },
              { label: "Company Name", key: "company_name" as const, type: "text" },
              { label: "Number of Shares", key: "shares" as const, type: "number" },
              { label: "Average Buy Price", key: "avg_buy_price" as const, type: "number" },
            ].map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-xs text-muted-foreground">{field.label}</label>
                <input
                  type={field.type}
                  value={form[field.key]}
                  onChange={(e) => setForm((p) => ({ ...p, [field.key]: e.target.value }))}
                  className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            ))}
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <button
              onClick={editModal ? handleEdit : handleAdd}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
            >
              {editModal ? "Save Changes" : "Add Stock"}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Stock">
          <p className="text-sm text-muted-foreground">Are you sure you want to remove this holding?</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => setDeleteConfirm(null)} className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground">Cancel</button>
            <button onClick={() => handleDelete(deleteConfirm)} className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-medium text-destructive-foreground hover:brightness-110">Delete</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-xl bg-card p-6 shadow-elevation animate-in fade-in zoom-in-95">
        <h2 className="mb-4 text-base font-semibold text-foreground">{title}</h2>
        {children}
      </div>
    </div>
  );
}
