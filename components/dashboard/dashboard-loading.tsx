export function DashboardLoading() {
  return (
    <div className="min-h-full bg-zinc-50 px-4 py-6 md:px-8">
      <div className="mb-4 h-6 w-40 animate-pulse rounded bg-zinc-200" />
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-14 animate-pulse rounded-xl bg-white" />
        ))}
      </div>
    </div>
  )
}
