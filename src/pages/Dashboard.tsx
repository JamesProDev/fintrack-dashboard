import { useState, useEffect } from "react";
import { DollarSign, TrendingUp, Calendar, BarChart3, Check } from "lucide-react";
import { MetricCard } from "@/components/MetricCard";
import { PortfolioChart } from "@/components/PortfolioChart";
import { supabase } from "@/lib/supabase";
import { getUserId, authFetch } from "@/lib/auth";
import { formatRelativeTime } from "@/lib/format";
import { SkeletonCard } from "@/components/SkeletonCard";
import type { Notification } from "@/types/database";
import { toast } from "sonner";

const API_URL = import.meta.env.VITE_API_URL || "";

const notifDot: Record<string, string> = {
  success: "bg-primary",
  alert: "bg-destructive",
  warning: "bg-warning",
  info: "bg-secondary",
};

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [totalSavings, setTotalSavings] = useState(0);
  const [totalStocks, setTotalStocks] = useState(0);
  const [todayChange, setTodayChange] = useState(0);
  const [monthChange, setMonthChange] = useState(0);
  const [allTimeGrowth, setAllTimeGrowth] = useState(0);
  const [todayPct, setTodayPct] = useState(0);
  const [monthPct, setMonthPct] = useState(0);
  const [allTimePct, setAllTimePct] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const userId = getUserId();

  useEffect(() => {
    async function load() {
      if (!userId) return;
      setLoading(true);

      // Fetch savings total
      const { data: savings } = await supabase
        .from("savings_accounts")
        .select("balance")
        .eq("user_id", userId);
      const savingsTotal = (savings || []).reduce((sum: number, s: any) => sum + (s.balance || 0), 0);
      setTotalSavings(savingsTotal);

      // Fetch stocks and prices
      let stocksTotal = 0;
      const { data: holdings } = await supabase
        .from("stock_holdings")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true);
      if (holdings && holdings.length > 0) {
        try {
          const tickers = holdings.map((h: any) => h.ticker).join(",");
          const res = await authFetch(`${API_URL}/api/stocks/prices?tickers=${tickers}`);
          if (res.ok) {
            const prices: Record<string, number> = await res.json();
            stocksTotal = holdings.reduce((sum: number, h: any) => {
              const price = prices[h.ticker] ?? h.avg_buy_price;
              return sum + price * h.shares;
            }, 0);
          } else {
            stocksTotal = holdings.reduce((sum: number, h: any) => sum + h.avg_buy_price * h.shares, 0);
          }
        } catch {
          stocksTotal = holdings.reduce((sum: number, h: any) => sum + h.avg_buy_price * h.shares, 0);
        }
      }
      setTotalStocks(stocksTotal);

      // Fetch earnings snapshots for change calculations
      const { data: snapshots } = await supabase
        .from("earnings_snapshots")
        .select("*")
        .eq("user_id", userId)
        .order("snapshot_date", { ascending: true });

      if (snapshots && snapshots.length > 0) {
        const latest = snapshots[snapshots.length - 1];
        setTodayChange(latest.daily_change || 0);
        setMonthChange(latest.monthly_change || 0);

        const totalNow = savingsTotal + stocksTotal;
        const first = snapshots[0];
        const growth = totalNow - (first.total_value || 0);
        setAllTimeGrowth(growth);
        setAllTimePct(first.total_value ? (growth / first.total_value) * 100 : 0);
        setTodayPct(totalNow > 0 ? (latest.daily_change / totalNow) * 100 : 0);
        setMonthPct(totalNow > 0 ? (latest.monthly_change / totalNow) * 100 : 0);
      }

      // Fetch recent notifications
      const { data: notifs } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5);
      setNotifications(
        (notifs || []).map((n: any) => ({ ...n, read: n.is_read }))
      );

      setLoading(false);
    }
    load();
  }, [userId]);

  const totalPortfolio = totalSavings + totalStocks;

  const markRead = async (id: string) => {
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true, is_read: true } : n)));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-foreground text-balance">Portfolio Overview</h1>

      {/* Metrics */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard title="Total Portfolio Value" value={totalPortfolio} change={allTimePct} icon={DollarSign} />
          <MetricCard title="Today's Earnings" value={todayChange} change={todayPct} icon={TrendingUp} />
          <MetricCard title="This Month's Earnings" value={monthChange} change={monthPct} icon={Calendar} />
          <MetricCard title="All-time Growth" value={allTimeGrowth} change={allTimePct} icon={BarChart3} />
        </div>
      )}

      {/* Chart + Notifications */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PortfolioChart />
        </div>

        {/* Notifications */}
        <div className="rounded-lg bg-card p-5 shadow-stroke">
          <h3 className="mb-4 text-sm font-medium text-foreground">Recent Notifications</h3>
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-muted" />)}
            </div>
          ) : notifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No notifications yet</p>
          ) : (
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
          )}
        </div>
      </div>
    </div>
  );
}
