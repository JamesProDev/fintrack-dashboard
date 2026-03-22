import { useState, useEffect, useRef, useCallback } from "react";
import {
  Search,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Star,
  StarOff,
  X,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { supabase, getWorkspaceId } from "@/lib/supabase";
import { getUserId } from "@/lib/auth";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { StockHolding } from "@/types/database";
import { toast } from "sonner";

const POPULAR = [
  "AAPL",
  "MSFT",
  "GOOGL",
  "TSLA",
  "NVDA",
  "META",
  "AMZN",
  "BTC-USD",
  "ETH-USD",
];

const CRYPTO_MAP: Record<string, string> = {
  "BTC-USD": "COINBASE:BTCUSD",
  "ETH-USD": "COINBASE:ETHUSD",
  "SOL-USD": "COINBASE:SOLUSD",
  "BNB-USD": "BINANCE:BNBUSDT",
  "XRP-USD": "COINBASE:XRPUSD",
  "ADA-USD": "COINBASE:ADAUSD",
  "DOGE-USD": "COINBASE:DOGEUSD",
  "DOT-USD": "COINBASE:DOTUSD",
  "AVAX-USD": "COINBASE:AVAXUSD",
  "MATIC-USD": "COINBASE:MATICUSD",
  "LINK-USD": "COINBASE:LINKUSD",
  "UNI-USD": "COINBASE:UNIUSD",
  "ATOM-USD": "COINBASE:ATOMUSD",
  "LTC-USD": "COINBASE:LTCUSD",
  "BCH-USD": "COINBASE:BCHUSD",
  "SHIB-USD": "BINANCE:SHIBUSDT",
  "TRX-USD": "BINANCE:TRXUSDT",
  "TON-USD": "BINANCE:TONUSDT",
  "NEAR-USD": "COINBASE:NEARUSD",
  "APT-USD": "COINBASE:APTUSD",
};

function convertToTradingView(ticker: string): string {
  if (CRYPTO_MAP[ticker]) return CRYPTO_MAP[ticker];
  if (ticker.endsWith("-USD")) {
    const coin = ticker.replace("-USD", "");
    return `BINANCE:${coin}USDT`;
  }
  return ticker;
}

interface QuoteData {
  price: number | null;
  change: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  volume: string;
  marketCap: string;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  name: string;
}

interface Favorite {
  id: string;
  ticker: string;
  label?: string;
}

interface SearchResult {
  symbol: string;
  name: string;
  exchDisp: string;
  typeDisp: string;
}

function TradingViewChart({
  ticker,
  interval,
}: {
  ticker: string;
  interval: string;
}) {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.innerHTML = "";

    const rangeMap: Record<string, string> = {
      "1D": "1D",
      "1W": "5D",
      "1M": "1M",
      "3M": "3M",
      "1Y": "12M",
    };

    const tvSymbol = convertToTradingView(ticker);
    const script = document.createElement("script");
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.innerHTML = JSON.stringify({
      symbol: tvSymbol,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#12121a",
      gridColor: "#1e1e2e",
      width: "100%",
      height: "500",
      allow_symbol_change: false,
      save_image: false,
      hide_top_toolbar: false,
      hide_legend: false,
      hide_side_toolbar: true,
      withdateranges: true,
      range: rangeMap[interval] || "1D",
    });

    const container = document.createElement("div");
    container.className = "tradingview-widget-container__widget";
    chartRef.current.appendChild(container);
    chartRef.current.appendChild(script);
  }, [ticker, interval]);

  return (
    <div
      ref={chartRef}
      className="tradingview-widget-container w-full"
      style={{ height: 500 }}
    />
  );
}

export default function Markets() {
  const [ticker, setTicker] = useState("AAPL");
  const [inputVal, setInputVal] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [holdings, setHoldings] = useState<StockHolding[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [selectedInterval, setSelectedInterval] = useState<string>("1D");
  const [activeTab, setActiveTab] = useState<
    "chart" | "portfolio" | "favorites"
  >("chart");
  const searchRef = useRef<HTMLDivElement>(null);
  const userId = getUserId();
  const workspaceId = getWorkspaceId();
  const API_URL = import.meta.env.VITE_API_URL || "";

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const fetchHoldings = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("stock_holdings")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true);
    setHoldings((data || []) as StockHolding[]);
  }, [workspaceId]);

  const fetchFavorites = useCallback(async () => {
    if (!workspaceId) return;
    const { data } = await supabase
      .from("market_favorites")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true });
    setFavorites((data || []) as Favorite[]);
  }, [workspaceId]);

  useRealtimeSync(
    useCallback(() => {
      fetchHoldings();
      fetchFavorites();
    }, [fetchHoldings, fetchFavorites]),
  );

  useEffect(() => {
    fetchHoldings();
  }, [fetchHoldings]);
  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  useEffect(() => {
    if (!inputVal.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_URL}/api/stocks/search?q=${encodeURIComponent(inputVal.trim())}`,
        );
        if (res.ok) {
          const data = (await res.json()) as SearchResult[];
          setSearchResults(data);
          setShowDropdown(data.length > 0);
        }
      } catch (_) {
        setSearchResults([]);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [inputVal, API_URL]);

  const fetchQuote = useCallback(async () => {
    setQuoteLoading(true);
    setQuote(null);
    try {
      const res = await fetch(
        `${API_URL}/api/stocks/market-data?ticker=${ticker}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { quote: QuoteData };
        setQuote(data.quote || null);
      }
    } catch (_) {
      setQuote(null);
    }
    setQuoteLoading(false);
  }, [ticker, API_URL]);

  useEffect(() => {
    fetchQuote();
  }, [fetchQuote]);

  const selectTicker = useCallback((t: string) => {
    setTicker(t);
    setInputVal("");
    setShowDropdown(false);
    setActiveTab("chart");
  }, []);

  const isFavorite = favorites.some((f) => f.ticker === ticker);

  const toggleFavorite = async () => {
    if (!userId || !workspaceId) return;
    if (isFavorite) {
      const fav = favorites.find((f) => f.ticker === ticker);
      if (!fav) return;
      await supabase.from("market_favorites").delete().eq("id", fav.id);
      setFavorites((prev) => prev.filter((f) => f.ticker !== ticker));
      toast.success(`${ticker} removed from favorites`);
    } else {
      const { data, error } = await supabase
        .from("market_favorites")
        .insert({
          user_id: userId,
          workspace_id: workspaceId,
          ticker,
          label: ticker,
        })
        .select()
        .single();
      if (!error && data) {
        setFavorites((prev) => [...prev, data as Favorite]);
        toast.success(`${ticker} added to favorites`);
      }
    }
  };

  const removeFavorite = async (id: string, t: string) => {
    await supabase.from("market_favorites").delete().eq("id", id);
    setFavorites((prev) => prev.filter((f) => f.id !== id));
    toast.success(`${t} removed from favorites`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Markets
        </h1>
        <button
          onClick={fetchQuote}
          className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="flex gap-1 rounded-lg bg-muted p-1 w-fit">
        {(
          [
            { key: "chart", label: "Chart" },
            { key: "portfolio", label: `My Portfolio (${holdings.length})` },
            { key: "favorites", label: `Favorites (${favorites.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${activeTab === tab.key ? "bg-card text-foreground shadow-stroke" : "text-muted-foreground hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "chart" && (
        <div className="space-y-3">
          <div className="relative" ref={searchRef}>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Search Market
            </p>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onFocus={() =>
                  searchResults.length > 0 && setShowDropdown(true)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && inputVal.trim())
                    selectTicker(inputVal.trim().toUpperCase());
                }}
                placeholder="Search stocks, ETFs, crypto e.g. Apple, AAPL, Bitcoin"
                className="w-full rounded-lg border border-border bg-card py-2.5 pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {inputVal && (
                <button
                  onClick={() => {
                    setInputVal("");
                    setSearchResults([]);
                    setShowDropdown(false);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {showDropdown && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border border-border bg-card shadow-elevation">
                {searchResults.map((result) => (
                  <button
                    key={result.symbol}
                    onClick={() => selectTicker(result.symbol)}
                    className="flex w-full items-center justify-between border-b border-border/50 px-4 py-3 text-left transition-colors last:border-0 hover:bg-accent"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-xs font-bold text-foreground">
                        {result.symbol.slice(0, 2)}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {result.symbol}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {result.name}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-muted-foreground">
                        {result.exchDisp}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {result.typeDisp}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Popular
            </p>
            <div className="flex flex-wrap gap-2">
              {POPULAR.map((t) => (
                <button
                  key={t}
                  onClick={() => selectTicker(t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${ticker === t ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground hover:bg-accent"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {quoteLoading && activeTab === "chart" && (
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="space-y-3">
            <div className="h-8 w-48 animate-pulse rounded bg-muted" />
            <div className="h-5 w-32 animate-pulse rounded bg-muted" />
            <div className="flex gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-10 w-20 animate-pulse rounded bg-muted"
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {quote && !quoteLoading && activeTab === "chart" && (
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-muted px-2.5 py-1 text-sm font-bold text-foreground">
                  {ticker}
                </span>
                {quote.name && (
                  <p className="text-sm text-muted-foreground">{quote.name}</p>
                )}
              </div>
              <div className="mt-2 flex items-end gap-3">
                <p className="text-3xl font-bold text-foreground">
                  $
                  {Number(quote.price || 0).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
                <p
                  className={`mb-1 flex items-center gap-0.5 text-sm font-medium ${Number(quote.change) >= 0 ? "text-primary" : "text-destructive"}`}
                >
                  {Number(quote.change) >= 0 ? (
                    <ArrowUpRight className="h-4 w-4" />
                  ) : (
                    <ArrowDownRight className="h-4 w-4" />
                  )}
                  {Number(quote.change) >= 0 ? "+" : ""}
                  {Number(quote.change || 0).toFixed(2)} (
                  {Number(quote.changePct || 0).toFixed(2)}%) today
                </p>
              </div>
            </div>
            <button
              onClick={toggleFavorite}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${isFavorite ? "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20" : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"}`}
            >
              {isFavorite ? (
                <>
                  <StarOff className="h-3.5 w-3.5" />
                  <span>Remove favorite</span>
                </>
              ) : (
                <>
                  <Star className="h-3.5 w-3.5" />
                  <span>Add to favorites</span>
                </>
              )}
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: "Today High",
                value: `$${Number(quote.high || 0).toFixed(2)}`,
              },
              {
                label: "Today Low",
                value: `$${Number(quote.low || 0).toFixed(2)}`,
              },
              {
                label: "52W High",
                value: quote.fiftyTwoWeekHigh
                  ? `$${Number(quote.fiftyTwoWeekHigh).toFixed(2)}`
                  : "N/A",
              },
              {
                label: "52W Low",
                value: quote.fiftyTwoWeekLow
                  ? `$${Number(quote.fiftyTwoWeekLow).toFixed(2)}`
                  : "N/A",
              },
              { label: "Volume", value: quote.volume },
              { label: "Market Cap", value: quote.marketCap },
            ].map((stat) => (
              <div key={stat.label} className="rounded-lg bg-muted px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">
                  {stat.label}
                </p>
                <p className="mt-0.5 text-sm font-medium text-foreground">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "chart" && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between px-4 pb-2 pt-3">
            <p className="text-sm font-medium text-foreground">
              {ticker} — Live Chart
            </p>
            <div className="flex gap-1">
              {["1D", "1W", "1M", "3M", "1Y"].map((i) => (
                <button
                  key={i}
                  onClick={() => setSelectedInterval(i)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${selectedInterval === i ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
          <TradingViewChart ticker={ticker} interval={selectedInterval} />
        </div>
      )}

      {activeTab === "portfolio" && (
        <div className="space-y-4">
          {holdings.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No stocks in your portfolio yet — add some from the Stocks page
              </p>
            </div>
          ) : (
            holdings.map((h) => (
              <div
                key={h.id}
                className="overflow-hidden rounded-lg border border-border bg-card"
              >
                <div className="flex items-center justify-between px-4 pb-2 pt-3">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-foreground">
                      {h.ticker}
                    </p>
                    {h.company_name && (
                      <p className="text-xs text-muted-foreground">
                        {h.company_name}
                      </p>
                    )}
                    <span className="rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      {h.shares} shares
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                      {["1D", "1W", "1M", "3M", "1Y"].map((i) => (
                        <button
                          key={i}
                          onClick={() => setSelectedInterval(i)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${selectedInterval === i ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                        >
                          {i}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => selectTicker(h.ticker)}
                      className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      Full chart
                    </button>
                  </div>
                </div>
                <TradingViewChart
                  ticker={h.ticker}
                  interval={selectedInterval}
                />
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "favorites" && (
        <div className="space-y-4">
          {favorites.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center">
              <Star className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">
                No favorites yet — search for a stock and click "Add to
                favorites"
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {favorites.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-1.5"
                  >
                    <button
                      onClick={() => selectTicker(f.ticker)}
                      className="text-xs font-medium text-amber-500 hover:text-amber-400"
                    >
                      {f.ticker}
                    </button>
                    <button
                      onClick={() => removeFavorite(f.id, f.ticker)}
                      className="ml-1 rounded p-0.5 text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              {favorites.map((f) => (
                <div
                  key={f.id}
                  className="overflow-hidden rounded-lg border border-border bg-card"
                >
                  <div className="flex items-center justify-between px-4 pb-2 pt-3">
                    <div className="flex items-center gap-2">
                      <Star className="h-3.5 w-3.5 text-amber-500" />
                      <p className="text-sm font-bold text-foreground">
                        {f.ticker}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex gap-1">
                        {["1D", "1W", "1M", "3M", "1Y"].map((i) => (
                          <button
                            key={i}
                            onClick={() => setSelectedInterval(i)}
                            className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${selectedInterval === i ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                          >
                            {i}
                          </button>
                        ))}
                      </div>
                      <button
                        onClick={() => removeFavorite(f.id, f.ticker)}
                        className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/10"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <TradingViewChart
                    ticker={f.ticker}
                    interval={selectedInterval}
                  />
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
