import { useState, useEffect, useCallback } from "react";
import { Plus, Landmark, Pencil, Trash2, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/format";
import { SkeletonCard } from "@/components/SkeletonCard";
import { EmptyState } from "@/components/EmptyState";
import type { SavingsAccount, BalanceHistory } from "@/types/database";
import { toast } from "sonner";

export default function Savings() {
  const [accounts, setAccounts] = useState<SavingsAccount[]>([]);
  const [history, setHistory] = useState<BalanceHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editModal, setEditModal] = useState<SavingsAccount | null>(null);
  const [addModal, setAddModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [newBalance, setNewBalance] = useState("");
  const [balanceNote, setBalanceNote] = useState("");
  const [saving, setSaving] = useState(false);

  const [newAccount, setNewAccount] = useState({ bank_name: "", account_name: "", balance: "", interest_rate: "", currency: "USD", notes: "" });

  const userId = getUserId();

  const fetchAccounts = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("savings_accounts")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) {
      toast.error("Failed to load savings accounts");
    } else {
      setAccounts(data || []);
    }
    setLoading(false);
  }, [userId]);

  const fetchHistory = useCallback(async () => {
    if (!userId) return;
    setHistoryLoading(true);
    const { data, error } = await supabase
      .from("balance_history")
      .select("*, savings_accounts(account_name, bank_name)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) {
      toast.error("Failed to load balance history");
    } else {
      setHistory(
        (data || []).map((h: any) => ({
          ...h,
          account_name: h.savings_accounts?.account_name,
          bank_name: h.savings_accounts?.bank_name,
        }))
      );
    }
    setHistoryLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchAccounts();
    fetchHistory();
  }, [fetchAccounts, fetchHistory]);

  const filteredHistory = history.filter(
    (h) =>
      !search ||
      h.account_name?.toLowerCase().includes(search.toLowerCase()) ||
      h.bank_name?.toLowerCase().includes(search.toLowerCase())
  );

  const handleEditBalance = async () => {
    if (!editModal || !newBalance) return;
    setSaving(true);
    const newBal = parseFloat(newBalance);
    const { error } = await supabase
      .from("savings_accounts")
      .update({ balance: newBal })
      .eq("id", editModal.id);
    if (error) {
      toast.error("Failed to update balance");
    } else {
      // Insert balance history record
      await supabase.from("balance_history").insert({
        account_id: editModal.id,
        previous_balance: editModal.balance,
        new_balance: newBal,
        change_amount: newBal - editModal.balance,
        reason: balanceNote || "Manual update",
      });
      toast.success("Balance updated");
      fetchAccounts();
      fetchHistory();
    }
    setSaving(false);
    setEditModal(null);
    setNewBalance("");
    setBalanceNote("");
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("savings_accounts").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete account");
    } else {
      toast.success("Account deleted");
      fetchAccounts();
      fetchHistory();
    }
    setDeleteConfirm(null);
  };

  const handleAddAccount = async () => {
    if (!userId) return;
    setSaving(true);
    const { error } = await supabase.from("savings_accounts").insert({
      user_id: userId,
      bank_name: newAccount.bank_name,
      account_name: newAccount.account_name,
      balance: parseFloat(newAccount.balance) || 0,
      interest_rate: parseFloat(newAccount.interest_rate) || 0,
      currency: newAccount.currency || "USD",
      notes: newAccount.notes || null,
    });
    if (error) {
      toast.error("Failed to add account");
    } else {
      toast.success("Account added");
      fetchAccounts();
    }
    setSaving(false);
    setAddModal(false);
    setNewAccount({ bank_name: "", account_name: "", balance: "", interest_rate: "", currency: "USD", notes: "" });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Savings Accounts</h1>
        <button
          onClick={() => setAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          Add Account
        </button>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No savings accounts yet"
          description="Add your first one to start tracking"
          action={
            <button onClick={() => setAddModal(true)} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
              Add Account
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((acc) => (
            <div key={acc.id} className="rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{acc.bank_name}</p>
                  <p className="mt-0.5 text-sm text-foreground">{acc.account_name}</p>
                </div>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  {acc.interest_rate}% APY
                </span>
              </div>
              <p className="mt-4 text-2xl font-semibold tracking-tight text-foreground">{formatCurrency(acc.balance)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Est. annual: {formatCurrency(acc.balance * (acc.interest_rate / 100))}
              </p>
              <div className="mt-3 flex items-end gap-[2px] h-6">
                {[40, 42, 41, 44, 43, 45, 44, 46, 45, 47].map((v, i) => (
                  <div key={i} className="flex-1 rounded-sm bg-primary/20" style={{ height: `${(v / 47) * 100}%` }} />
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => { setEditModal(acc); setNewBalance(acc.balance.toString()); }}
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
            </div>
          ))}
        </div>
      )}

      {/* Balance History Table */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">Balance History</h3>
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
        {historyLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-muted" />)}
          </div>
        ) : filteredHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No balance history yet</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {["Account", "Bank", "Date", "Previous", "New", "Change", "Reason"].map((h) => (
                    <th key={h} className="pb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((h) => (
                  <tr key={h.id} className="border-b border-border/50 transition-colors hover:bg-accent/30">
                    <td className="py-2.5 text-xs text-foreground">{h.account_name}</td>
                    <td className="py-2.5 text-xs text-muted-foreground">{h.bank_name}</td>
                    <td className="py-2.5 text-xs text-muted-foreground">{formatDate(h.created_at)}</td>
                    <td className="py-2.5 text-xs text-foreground">{formatCurrency(h.previous_balance)}</td>
                    <td className="py-2.5 text-xs text-foreground">{formatCurrency(h.new_balance)}</td>
                    <td className={`py-2.5 text-xs font-medium ${h.change_amount >= 0 ? "text-primary" : "text-destructive"}`}>
                      {h.change_amount >= 0 ? "+" : ""}{formatCurrency(h.change_amount)}
                    </td>
                    <td className="py-2.5 text-xs text-muted-foreground">{h.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Balance Modal */}
      {editModal && (
        <Modal onClose={() => setEditModal(null)} title="Edit Balance">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">New Balance</label>
              <input type="number" step="0.01" value={newBalance} onChange={(e) => setNewBalance(e.target.value)}
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Note (optional)</label>
              <input value={balanceNote} onChange={(e) => setBalanceNote(e.target.value)} placeholder="e.g. Monthly deposit"
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>
            <button onClick={handleEditBalance} disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
              {saving ? "Updating…" : "Update Balance"}
            </button>
          </div>
        </Modal>
      )}

      {/* Add Account Modal */}
      {addModal && (
        <Modal onClose={() => setAddModal(false)} title="Add Savings Account">
          <div className="space-y-3">
            {[
              { label: "Bank Name", key: "bank_name" as const, type: "text" },
              { label: "Account Name", key: "account_name" as const, type: "text" },
              { label: "Starting Balance", key: "balance" as const, type: "number" },
              { label: "Interest Rate (%)", key: "interest_rate" as const, type: "number" },
            ].map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-xs text-muted-foreground">{field.label}</label>
                <input type={field.type} value={newAccount[field.key]}
                  onChange={(e) => setNewAccount((p) => ({ ...p, [field.key]: e.target.value }))}
                  className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
              </div>
            ))}
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Currency</label>
              <select value={newAccount.currency} onChange={(e) => setNewAccount((p) => ({ ...p, currency: e.target.value }))}
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary">
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Notes (optional)</label>
              <input value={newAccount.notes} onChange={(e) => setNewAccount((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Optional notes"
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>
            <button onClick={handleAddAccount} disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
              {saving ? "Adding…" : "Add Account"}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Account">
          <p className="text-sm text-muted-foreground">Are you sure? This action cannot be undone.</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => setDeleteConfirm(null)} className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground">Cancel</button>
            <button onClick={() => handleDelete(deleteConfirm)}
              className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-medium text-destructive-foreground transition-all hover:brightness-110">Delete</button>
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
