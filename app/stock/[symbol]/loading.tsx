export default function StockLoading() {
  return (
    <main role="status" className="mx-auto max-w-[1320px] px-4 py-8 text-gray-400">
      <p className="mb-5 text-sm">Loading stock price…</p>
      <div aria-hidden="true" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] motion-safe:animate-pulse">
        <div className="space-y-5">
          <div className="h-44 rounded-3xl border border-[#263630] bg-[#101416]" />
          <div className="h-80 rounded-2xl border border-[#222] bg-[#111]" />
        </div>
        <div className="h-56 rounded-2xl border border-[#222] bg-[#111]" />
      </div>
    </main>
  );
}
