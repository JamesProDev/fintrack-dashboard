export function SkeletonCard() {
  return (
    <div className="rounded-lg bg-card p-5 shadow-stroke">
      <div className="flex items-start justify-between">
        <div className="h-9 w-9 animate-pulse-skeleton rounded-md bg-muted" />
        <div className="h-5 w-14 animate-pulse-skeleton rounded-full bg-muted" />
      </div>
      <div className="mt-3 h-7 w-32 animate-pulse-skeleton rounded bg-muted" />
      <div className="mt-2 h-4 w-20 animate-pulse-skeleton rounded bg-muted" />
    </div>
  );
}
