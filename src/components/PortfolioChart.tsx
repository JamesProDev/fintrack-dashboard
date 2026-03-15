import { useState, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { formatCurrency } from "@/lib/format";

export function PortfolioChart() {
  const [view, setView] = useState<"monthly" | "daily">("monthly");
  const [data, setData] = useState<{ date: string; value: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const userId = getUserId();

  useEffect(() => {
    async function load() {
      if (!userId) return;
      setLoading(true);
      const { data: snapshots } = await supabase
        .from("earnings_snapshots")
        .select("snapshot_date, total_value")
        .eq("user_id", userId)
        .order("snapshot_date", { ascending: true });

      if (snapshots && snapshots.length > 0) {
        if (view === "monthly") {
          // Group by month
          const monthly: Record<string, number> = {};
          snapshots.forEach((s: any) => {
            const d = new Date(s.snapshot_date);
            const key = d.toLocaleString("en-US", { month: "short" });
            monthly[key] = s.total_value;
          });
          setData(Object.entries(monthly).map(([date, value]) => ({ date, value })));
        } else {
          // Last 7 entries as daily
          const recent = snapshots.slice(-7);
          setData(
            recent.map((s: any) => ({
              date: new Date(s.snapshot_date).toLocaleDateString("en-US", { weekday: "short" }),
              value: s.total_value,
            }))
          );
        }
      } else {
        setData([]);
      }
      setLoading(false);
    }
    load();
  }, [userId, view]);

  return (
    <div className="rounded-lg bg-card p-5 shadow-stroke">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">Portfolio Growth</h3>
        <div className="flex gap-1 rounded-md bg-muted p-0.5">
          {(["daily", "monthly"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${
                view === v ? "bg-card text-foreground shadow-stroke" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="h-[300px] animate-pulse rounded bg-muted" />
      ) : data.length === 0 ? (
        <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
          No portfolio data yet
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={data}>
            <defs>
              <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(160, 84%, 39%)" stopOpacity={0.2} />
                <stop offset="95%" stopColor="hsl(160, 84%, 39%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(240, 14%, 15%)" vertical={false} />
            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "hsl(215, 16%, 47%)" }} />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "hsl(215, 16%, 47%)" }}
              tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="hsl(160, 84%, 39%)"
              strokeWidth={2}
              fill="url(#colorValue)"
              activeDot={{ r: 4, fill: "hsl(160, 84%, 39%)", strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

function CustomTooltip({ active, payload }: any) {
  if (active && payload?.length) {
    return (
      <div className="rounded-lg bg-card px-3 py-2 shadow-elevation">
        <p className="text-[11px] text-muted-foreground">{payload[0].payload.date}</p>
        <p className="text-sm font-medium text-foreground">{formatCurrency(payload[0].value)}</p>
      </div>
    );
  }
  return null;
}
