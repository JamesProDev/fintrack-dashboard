import { useEffect } from "react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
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
  "todos",
];

type RowWithUserId = {
  user_id?: string;
  [key: string]: unknown;
};

export function useRealtimeSync(onRemoteChange: () => void) {
  useEffect(() => {
    const workspaceId = getWorkspaceId();
    if (!workspaceId) return;

    const channels = TABLES.map((table) => {
      const channel = supabase
        .channel(`realtime:${table}:${workspaceId}:${Date.now()}`)
        .on<RowWithUserId>(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table,
            filter: `workspace_id=eq.${workspaceId}`,
          },
          (_payload: RealtimePostgresChangesPayload<RowWithUserId>) => {
            onRemoteChange();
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
