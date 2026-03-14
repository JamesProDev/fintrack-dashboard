import { type LucideIcon } from "lucide-react";
import { formatCurrency, formatPercent } from "@/lib/format";

interface MetricCardProps {
  title: string;
  value: number;
  change: number;
  icon: LucideIcon;
  isCurrency?: boolean;
}

export function MetricCard({ title, value, change, icon: Icon, isCurrency = true }: MetricCardProps) {
  const isPositive = change >= 0;
  return (
    <div className="rounded-lg bg-card p-5 shadow-stroke transition-shadow hover:shadow-elevation">
      <div className="flex items-start justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
            isPositive ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"
          }`}
        >
          {formatPercent(change)}
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
        {isCurrency ? formatCurrency(value) : formatNumber(value)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{title}</p>
    </div>
  );
}

function formatNumber(v: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);
}
