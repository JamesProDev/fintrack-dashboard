import { useEffect } from "react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { RealtimePostgresChangesPayload } from "@supabase/supabase-js";

const TABLES = [
  "checking_accounts",
  "savings_accounts",
  "stock_holdings",
  "crypto_holdings",
  "account_transfers",
  "account_sends",
  "notifications",
  "earnings_snapshots",
  "market_favorites",
];

type RowWithUserId = {
  user_id?: string;
  [key: string]: unknown;
};

export function useRealtimeSync(onRemoteChange: () => void) {
  useEffect(() => {
    const workspaceId = getWorkspaceId();
    const userId = getUserId();
    if (!workspaceId) return;

    const channels = TABLES.map((table) => {
      const channel = supabase
        .channel(`realtime:${table}:${workspaceId}`)
        .on<RowWithUserId>(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table,
            filter: `workspace_id=eq.${workspaceId}`,
          },
          (payload: RealtimePostgresChangesPayload<RowWithUserId>) => {
            const newRow = payload.new as RowWithUserId | null;
            const oldRow = payload.old as RowWithUserId | null;
            const changedBy = newRow?.user_id ?? oldRow?.user_id ?? null;
            if (changedBy && changedBy !== userId) {
              onRemoteChange();
            }
          },
        )
        .subscribe();

      return channel;
    });

    return () => {
      channels.forEach((ch) => supabase.removeChannel(ch));
    };
  }, [onRemoteChange]);
}
