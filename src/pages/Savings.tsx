import { useState } from "react";
import { Plus, Landmark, Pencil, Trash2, Search } from "lucide-react";
import { mockSavings, mockBalanceHistory } from "@/lib/mock-data";
import { formatCurrency, formatDate, formatPercent } from "@/lib/format";
import type { SavingsAccount } from "@/types/database";

export default function Savings() {
  const [accounts, setAccounts] = useState(mockSavings);
  const [history] = useState(mockBalanceHistory);
  const [search, setSearch] = useState("");
  const [editModal, setEditModal] = useState<SavingsAccount | null>(null);
  const [addModal, setAddModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [newBalance, setNewBalance] = useState("");
  const [balanceNote, setBalanceNote] = useState("");

  // Add account form state
  const [newAccount, setNewAccount] = useState({ bank_name: "", account_name: "", balance: "", interest_rate: "" });

  const filteredHistory = history.filter(
    (h) =>
      !search ||
      h.account_name?.toLowerCase().includes(search.toLowerCase()) ||
      h.bank_name?.toLowerCase().includes(search.toLowerCase())
  );

  const handleEditBalance = () => {
    if (!editModal || !newBalance) return;
    setAccounts((prev) =>
      prev.map((a) => (a.id === editModal.id ? { ...a, balance: parseFloat(newBalance) } : a))
    );
    setEditModal(null);
    setNewBalance("");
    setBalanceNote("");
  };

  const handleDelete = (id: string) => {
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    setDeleteConfirm(null);
  };

  const handleAddAccount = () => {
    const account: SavingsAccount = {
      id: crypto.randomUUID(),
      user_id: "u1",
      bank_name: newAccount.bank_name,
      account_name: newAccount.account_name,
      balance: parseFloat(newAccount.balance) || 0,
      interest_rate: parseFloat(newAccount.interest_rate) || 0,
      created_at: new Date().toISOString(),
    };
    setAccounts((prev) => [...prev, account]);
    setAddModal(false);
    setNewAccount({ bank_name: "", account_name: "", balance: "", interest_rate: "" });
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
      {accounts.length === 0 ? (
        <div className="flex flex-col items-center py-16">
          <Landmark className="h-10 w-10 text-muted-foreground" />
          <p className="mt-3 text-sm text-foreground">No savings accounts yet</p>
          <p className="text-xs text-muted-foreground">Add your first one to start tracking</p>
        </div>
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
              {/* Mini sparkline */}
              <div className="mt-3 flex items-end gap-[2px] h-6">
                {[40, 42, 41, 44, 43, 45, 44, 46, 45, 47].map((v, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-sm bg-primary/20"
                    style={{ height: `${(v / 47) * 100}%` }}
                  />
                ))}
              </div>
              <div className="mt-4 flex gap-2">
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
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border">
                {["Account", "Bank", "Date", "Previous", "New", "Change", "Reason"].map((h) => (
                  <th key={h} className="pb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {h}
                  </th>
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
                    {h.change_amount >= 0 ? "+" : ""}
                    {formatCurrency(h.change_amount)}
                  </td>
                  <td className="py-2.5 text-xs text-muted-foreground">{h.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Balance Modal */}
      {editModal && (
        <Modal onClose={() => setEditModal(null)} title="Edit Balance">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">New Balance</label>
              <input
                type="number"
                step="0.01"
                value={newBalance}
                onChange={(e) => setNewBalance(e.target.value)}
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Note (optional)</label>
              <input
                value={balanceNote}
                onChange={(e) => setBalanceNote(e.target.value)}
                placeholder="e.g. Monthly deposit"
                className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleEditBalance}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
            >
              Update Balance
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
                <input
                  type={field.type}
                  value={newAccount[field.key]}
                  onChange={(e) => setNewAccount((p) => ({ ...p, [field.key]: e.target.value }))}
                  className="w-full rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            ))}
            <button
              onClick={handleAddAccount}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
            >
              Add Account
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Account">
          <p className="text-sm text-muted-foreground">Are you sure? This action cannot be undone.</p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setDeleteConfirm(null)}
              className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground"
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

function Modal({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-card p-6 shadow-elevation animate-in fade-in zoom-in-95"
      >
        <h2 className="mb-4 text-base font-semibold text-foreground">{title}</h2>
        {children}
      </div>
    </div>
  );
}
