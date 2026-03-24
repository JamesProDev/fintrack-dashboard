import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Trash2, X, Download } from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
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

interface Unit {
  id: string;
  name: string;
  price: number;
  currency: string;
}

interface Payment {
  id: string;
  amount: number;
  payment_date: string;
  note: string | null;
  created_at: string;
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

export default function RealEstatePayments() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [unit, setUnit] = useState<Unit | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  const workspaceId = getWorkspaceId();

  const fetchAll = useCallback(async () => {
    if (!id || !workspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [unitRes, paymentsRes] = await Promise.all([
      supabase
        .from("real_estate_units")
        .select("id, name, price, currency")
        .eq("id", id)
        .single(),
      supabase
        .from("real_estate_payments")
        .select("*")
        .eq("unit_id", id)
        .order("payment_date", { ascending: false }),
    ]);
    if (unitRes.error) {
      toast.error("Unit not found");
      navigate("/real-estate");
      return;
    }
    setUnit(unitRes.data as Unit);
    setPayments((paymentsRes.data || []) as Payment[]);
    setLoading(false);
  }, [id, workspaceId, navigate]);

  useRealtimeSync(
    useCallback(() => {
      fetchAll();
    }, [fetchAll]),
  );
  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleDelete = async (paymentId: string) => {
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

  const downloadCSV = () => {
    if (!unit) return;
    const headers = ["Date", "Amount", `Currency`, "Note"];
    const rows = payments.map((p) => [
      p.payment_date,
      p.amount.toFixed(2),
      unit.currency,
      p.note || "—",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payments-${unit.name.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }

  if (!unit) return null;

  const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const paidPct =
    unit.price > 0 ? Math.min((totalPaid / unit.price) * 100, 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/real-estate/${id}`)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {unit.name} — Payment History
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {payments.length} payments · {paidPct.toFixed(1)}% of total paid
            </p>
          </div>
        </div>
        <button
          onClick={downloadCSV}
          disabled={payments.length === 0}
          className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <p className="text-[11px] text-muted-foreground">Total Price</p>
          <p className="mt-1 text-lg font-bold text-foreground">
            {formatWithCurrency(unit.price, unit.currency)}
          </p>
        </div>
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <p className="text-[11px] text-muted-foreground">Total Paid</p>
          <p className="mt-1 text-lg font-bold text-primary">
            {formatWithCurrency(totalPaid, unit.currency)}
          </p>
        </div>
        <div className="rounded-lg bg-card p-4 shadow-stroke">
          <p className="text-[11px] text-muted-foreground">Remaining</p>
          <p className="mt-1 text-lg font-bold text-amber-500">
            {formatWithCurrency(
              Math.max(unit.price - totalPaid, 0),
              unit.currency,
            )}
          </p>
        </div>
      </div>

      {/* Progress */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-foreground">
            Overall Progress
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
      </div>

      {/* Full Payments Table */}
      <div className="rounded-lg bg-card p-5 shadow-stroke">
        <h3 className="mb-4 text-sm font-medium text-foreground">
          All Payments
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {payments.length}
          </span>
        </h3>
        {payments.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No payments recorded yet
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {["#", "Date", "Amount", "Note", ""].map((h) => (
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
                {payments.map((p, i) => (
                  <tr
                    key={p.id}
                    className="border-b border-border/50 transition-colors hover:bg-accent/30"
                  >
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {payments.length - i}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(p.payment_date)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-semibold text-primary whitespace-nowrap">
                      {formatWithCurrency(p.amount, unit.currency)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {p.note || "—"}
                    </td>
                    <td className="py-2.5">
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
                  <td
                    colSpan={2}
                    className="py-2.5 pr-4 text-xs font-medium text-foreground"
                  >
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
        )}
      </div>

      {/* Delete Confirm */}
      {deletePaymentId && (
        <Modal onClose={() => setDeletePaymentId(null)} title="Delete Payment">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete this payment?
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setDeletePaymentId(null)}
              className="flex-1 rounded-lg bg-muted py-2.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              Cancel
            </button>
            <button
              onClick={() => handleDelete(deletePaymentId)}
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
