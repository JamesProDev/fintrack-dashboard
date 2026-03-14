import { DollarSign, TrendingUp, Calendar, BarChart3, Check } from "lucide-react";
import { MetricCard } from "@/components/MetricCard";
import { PortfolioChart } from "@/components/PortfolioChart";
import { mockNotifications } from "@/lib/mock-data";
import { formatRelativeTime } from "@/lib/format";
import { useState } from "react";

const notifDot: Record<string, string> = {
  success: "bg-primary",
  alert: "bg-destructive",
  warning: "bg-warning",
  info: "bg-secondary",
};

export default function Dashboard() {
  const [notifications, setNotifications] = useState(mockNotifications.slice(0, 5));

  const markRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-foreground text-balance">Portfolio Overview</h1>

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard title="Total Portfolio Value" value={124592.40} change={8.42} icon={DollarSign} />
        <MetricCard title="Today's Earnings" value={342.18} change={0.27} icon={TrendingUp} />
        <MetricCard title="This Month's Earnings" value={2841.50} change={2.33} icon={Calendar} />
        <MetricCard title="All-time Growth" value={18592.40} change={17.52} icon={BarChart3} />
      </div>

      {/* Chart + Notifications */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PortfolioChart />
        </div>

        {/* Notifications */}
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <h3 className="mb-4 text-sm font-medium text-foreground">Recent Notifications</h3>
          <div className="space-y-1">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`group flex items-start gap-3 rounded-md px-3 py-2.5 transition-colors ${
                  !n.read ? "bg-muted/30" : "hover:bg-accent/50"
                }`}
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notifDot[n.type]}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-foreground">{n.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{n.message}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">{formatRelativeTime(n.created_at)}</p>
                </div>
                {!n.read && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="shrink-0 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                    title="Mark as read"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
