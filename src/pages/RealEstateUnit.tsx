import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Trash2,
  X,
  Building2,
  Calendar,
  CheckSquare,
  Square,
  TrendingUp,
  Wallet,
  ExternalLink,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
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
}

interface Payment {
  id: string;
  amount: number;
  payment_date: string;
  note: string | null;
  created_at: string;
}

interface ScheduleRow {
  id: string;
  due_date: string;
  is_paid: boolean;
  paid_at: string | null;
  note: string | null;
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

export default function RealEstateUnit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [unit, setUnit] = useState<Unit | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [schedule, setSchedule] = useState<ScheduleRow[]>([]);
  const [rates, setRates] = useState<Record<string, number>>({
    USD: 1,
    AED: 3.67,
    EUR: 0.92,
  });
  const [loading, setLoading] = useState(true);
  const [addPaymentModal, setAddPaymentModal] = useState(false);
  const [addScheduleModal, setAddScheduleModal] = useState(false);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    payment_date: new Date().toISOString().split("T")[0],
    note: "",
  });
  const [scheduleForm, setScheduleForm] = useState({ due_date: "", note: "" });

  const userId = getUserId();
  const workspaceId = getWorkspaceId();

  const fetchAll = useCallback(async () => {
    if (!id || !workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [unitRes, paymentsRes, scheduleRes] = await Promise.all([
      supabase.from("real_estate_units").select("*").eq("id", id).single(),
      supabase
        .from("real_estate_payments")
        .select("*")
        .eq("unit_id", id)
        .order("payment_date", { ascending: false }),
      supabase
        .from("real_estate_schedule")
        .select("*")
        .eq("unit_id", id)
        .order("due_date", { ascending: true }),
    ]);
    if (unitRes.error) {
      toast.error("Unit not found");
      navigate("/real-estate");
      return;
    }
    setUnit(unitRes.data as Unit);
    setPayments((paymentsRes.data || []) as Payment[]);
    setSchedule((scheduleRes.data || []) as ScheduleRow[]);
    setLoading(false);
  }, [id, workspaceId, navigate]);

  useRealtimeSync(
    useCallback(() => {
      fetchAll();
    }, [fetchAll]),
  );

  useEffect(() => {
    fetchAll();
    fetchExchangeRates().then(setRates);
  }, [fetchAll]);

  const handleAddPayment = async () => {
    if (!userId || !workspaceId || !id || !unit) return;
    if (!paymentForm.amount || parseFloat(paymentForm.amount) <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (!paymentForm.payment_date) {
      toast.error("Enter a payment date");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("real_estate_payments").insert({
      unit_id: id,
      workspace_id: workspaceId,
      user_id: userId,
      amount: parseFloat(paymentForm.amount),
      payment_date: paymentForm.payment_date,
      note: paymentForm.note.trim() || null,
    });
    if (error) {
      toast.error("Failed to add payment: " + error.message);
    } else {
      toast.success("Payment added");
      setAddPaymentModal(false);
      setPaymentForm({
        amount: "",
        payment_date: new Date().toISOString().split("T")[0],
        note: "",
      });
      fetchAll();
    }
    setSaving(false);
  };

  const handleDeletePayment = async (paymentId: string) => {
    const { error } = await supabase
      .from("real_estate_payments")
      .delete()
      .eq("id", paymentId);
    if (error) {
      toast.error("Failed to delete payment");
      return;
    }
    toast.success("Payment deleted");
    setDeletePaymentId(null);
    fetchAll();
  };

  const handleAddSchedule = async () => {
    if (!userId || !workspaceId || !id) return;
    if (!scheduleForm.due_date) {
      toast.error("Enter a due date");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("real_estate_schedule").insert({
      unit_id: id,
      workspace_id: workspaceId,
      due_date: scheduleForm.due_date,
      is_paid: false,
      note: scheduleForm.note.trim() || null,
    });
    if (error) {
      toast.error("Failed to add schedule entry: " + error.message);
    } else {
      toast.success("Schedule entry added");
      setAddScheduleModal(false);
      setScheduleForm({ due_date: "", note: "" });
      fetchAll();
    }
    setSaving(false);
  };

  const handleToggleSchedule = async (row: ScheduleRow) => {
    const newPaid = !row.is_paid;
    const { error } = await supabase
      .from("real_estate_schedule")
      .update({
        is_paid: newPaid,
        paid_at: newPaid ? new Date().toISOString() : null,
      })
      .eq("id", row.id);
    if (error) {
      toast.error("Failed to update");
      return;
    }
    fetchAll();
  };

  const handleDeleteSchedule = async (rowId: string) => {
    await supabase.from("real_estate_schedule").delete().eq("id", rowId);
    fetchAll();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }

  if (!unit) return null;

  const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = Math.max(unit.price - totalPaid, 0);
  const paidPct =
    unit.price > 0 ? Math.min((totalPaid / unit.price) * 100, 100) : 0;
  const monthsLeft =
    unit.monthly_payment > 0 ? Math.ceil(remaining / unit.monthly_payment) : 0;
  const schedulePaid = schedule.filter((s) => s.is_paid).length;
  const scheduleTotal = schedule.length;
  const rate = rates[unit.currency] || 1;
  const toUSD = (amount: number) => amount / rate;
  const recentPayments = payments.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Header — no delete button */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate("/real-estate")}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {unit.name}
          </h1>
          {unit.notes && (
            <p className="mt-0.5 text-xs text-muted-foreground">{unit.notes}</p>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 mb-2">
            <Building2 className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="text-lg font-bold text-foreground">
            {formatWithCurrency(unit.price, unit.currency)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            ≈ $
            {toUSD(unit.price).toLocaleString("en-US", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}{" "}
            USD
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Total Price</p>
        </div>
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 mb-2">
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <p className="text-lg font-bold text-primary">
            {formatWithCurrency(totalPaid, unit.currency)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            ≈ $
            {toUSD(totalPaid).toLocaleString("en-US", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}{" "}
            USD
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Total Paid</p>
        </div>
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 mb-2">
            <Wallet className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-lg font-bold text-amber-500">
            {formatWithCurrency(remaining, unit.currency)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            ≈ $
            {toUSD(remaining).toLocaleString("en-US", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}{" "}
            USD
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Remaining</p>
        </div>
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 mb-2">
            <Calendar className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="text-lg font-bold text-foreground">
            {monthsLeft > 0 ? `${monthsLeft}mo` : "Done"}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Months Left</p>
        </div>
      </div>

      {/* Progress */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-foreground">
            Payment Progress
          </p>
          <span className="text-sm font-bold text-primary">
            {paidPct.toFixed(2)}%
          </span>
        </div>
        <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500"
            style={{ width: `${paidPct}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{formatWithCurrency(totalPaid, unit.currency)} paid</span>
          <span>{formatWithCurrency(remaining, unit.currency)} remaining</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-muted/40 px-3 py-2">
            <p className="text-muted-foreground">Monthly Payment</p>
            <p className="font-semibold text-foreground">
              {formatWithCurrency(unit.monthly_payment, unit.currency)}
            </p>
          </div>
          <div className="rounded-lg bg-muted/40 px-3 py-2">
            <p className="text-muted-foreground">Purchase Date</p>
            <p className="font-semibold text-foreground">
              {unit.purchase_date ? formatDate(unit.purchase_date) : "—"}
            </p>
          </div>
          <div className="rounded-lg bg-muted/40 px-3 py-2">
            <p className="text-muted-foreground">Schedule</p>
            <p className="font-semibold text-foreground">
              {schedulePaid}/{scheduleTotal} paid
            </p>
          </div>
        </div>
      </div>

      {/* Payment History — last 3 only */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">
            Recent Payments
            {payments.length > 0 && (
              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {payments.length} total
              </span>
            )}
          </h3>
          <div className="flex items-center gap-2">
            {payments.length > 3 && (
              <button
                onClick={() => navigate(`/real-estate/${id}/payments`)}
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                View all <ExternalLink className="h-3 w-3" />
              </button>
            )}
            <button
              onClick={() => setAddPaymentModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-all hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" /> Add Payment
            </button>
          </div>
        </div>
        {payments.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No payments recorded yet
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border">
                    {["Date", "Amount", "Note", ""].map((h) => (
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
                  {recentPayments.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-border/50 transition-colors hover:bg-accent/30"
                    >
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {formatDate(p.payment_date)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-semibold text-primary">
                        {formatWithCurrency(p.amount, unit.currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        {p.note || "—"}
                      </td>
                      <td className="py-2.5 pr-4">
                        <button
                          onClick={() => setDeletePaymentId(p.id)}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border">
                    <td className="py-2.5 pr-4 text-xs font-medium text-foreground">
                      Total
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-bold text-primary">
                      {formatWithCurrency(totalPaid, unit.currency)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
            {payments.length > 3 && (
              <button
                onClick={() => navigate(`/real-estate/${id}/payments`)}
                className="mt-3 w-full rounded-lg bg-muted py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent flex items-center justify-center gap-2"
              >
                <ExternalLink className="h-3.5 w-3.5" /> View All{" "}
                {payments.length} Payments
              </button>
            )}
          </>
        )}
      </div>

      {/* Payment Schedule */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-foreground">
              Payment Schedule
              {schedule.length > 0 && (
                <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {schedulePaid}/{scheduleTotal}
                </span>
              )}
            </h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Track your monthly due dates
            </p>
          </div>
          <button
            onClick={() => setAddScheduleModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            <Plus className="h-3.5 w-3.5" /> Add Date
          </button>
        </div>
        {schedule.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No schedule dates added yet
          </p>
        ) : (
          <div className="space-y-2">
            {schedule.map((row) => (
              <div
                key={row.id}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${row.is_paid ? "bg-primary/5 border border-primary/20" : "bg-muted/40"}`}
              >
                <button
                  onClick={() => handleToggleSchedule(row)}
                  className="shrink-0 text-muted-foreground transition-colors hover:text-primary"
                >
                  {row.is_paid ? (
                    <CheckSquare className="h-4 w-4 text-primary" />
                  ) : (
                    <Square className="h-4 w-4" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-xs font-medium ${row.is_paid ? "text-muted-foreground line-through" : "text-foreground"}`}
                  >
                    {formatDate(row.due_date)}
                  </p>
                  {row.note && (
                    <p className="text-[11px] text-muted-foreground">
                      {row.note}
                    </p>
                  )}
                  {row.is_paid && row.paid_at && (
                    <p className="text-[11px] text-primary">
                      Paid on {formatDate(row.paid_at)}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${row.is_paid ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-500"}`}
                >
                  {row.is_paid ? "Paid" : "Pending"}
                </span>
                <button
                  onClick={() => handleDeleteSchedule(row.id)}
                  className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Payment Modal */}
      {addPaymentModal && (
        <Modal onClose={() => setAddPaymentModal(false)} title="Add Payment">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Amount ({unit.currency})
              </label>
              <input
                type="number"
                value={paymentForm.amount}
                onChange={(e) =>
                  setPaymentForm((p) => ({ ...p, amount: e.target.value }))
                }
                placeholder="e.g. 5000"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentForm.payment_date}
                onChange={(e) =>
                  setPaymentForm((p) => ({
                    ...p,
                    payment_date: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Note (optional)
              </label>
              <input
                type="text"
                value={paymentForm.note}
                onChange={(e) =>
                  setPaymentForm((p) => ({ ...p, note: e.target.value }))
                }
                placeholder="e.g. January installment"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleAddPayment}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Payment"}
            </button>
          </div>
        </Modal>
      )}

      {/* Add Schedule Modal */}
      {addScheduleModal && (
        <Modal
          onClose={() => setAddScheduleModal(false)}
          title="Add Schedule Date"
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Due Date
              </label>
              <input
                type="date"
                value={scheduleForm.due_date}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, due_date: e.target.value }))
                }
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Note (optional)
              </label>
              <input
                type="text"
                value={scheduleForm.note}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, note: e.target.value }))
                }
                placeholder="e.g. March 2025 payment"
                className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              onClick={handleAddSchedule}
              disabled={saving}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add Date"}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Payment Confirm */}
      {deletePaymentId && (
        <Modal onClose={() => setDeletePaymentId(null)} title="Delete Payment">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete this payment record?
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setDeletePaymentId(null)}
              className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              Cancel
            </button>
            <button
              onClick={() => handleDeletePayment(deletePaymentId)}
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
