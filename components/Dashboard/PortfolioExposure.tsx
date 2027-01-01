import Link from "next/link";
import { Panel, SectionTitle } from "@/components/ui/Page";
import { formatMoney } from "@/lib/client/useQuotes";
import type { Exposure } from "@/lib/dashboard/personalization";

export default function PortfolioExposure({ exposure }: { exposure: Exposure }) {
  const partial = exposure.unavailable > 0;
  return (
    <>
      <SectionTitle aside={<Link href="/portfolio" className="hover:text-white">Open holdings →</Link>}>Portfolio exposure</SectionTitle>
      <Panel>
        <p className="mb-4 text-sm text-[#aaa]">
          {exposure.priced} of {exposure.totalRows} recorded holdings priced. Share of market value within each currency.
        </p>
        {partial && <p role="status" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          Partial coverage: {exposure.unavailable} holding{exposure.unavailable === 1 ? "" : "s"} excluded. The percentages reflect only the priced holdings, not your complete portfolio.
        </p>}
        {exposure.groups.length === 0 ? (
          <p className="text-sm text-[#aaa]">Exposure is unavailable until usable quotes are returned.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {exposure.groups.map((group) => (
              <div key={group.currency} className="min-w-0 rounded-xl border border-[#262626] bg-[#101010] p-4">
                <p className="text-xs font-medium text-[#aaa]">{group.currency} · {group.positions.length} listing{group.positions.length === 1 ? "" : "s"}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(group.total, group.currency)}</p>
                <p className="mt-1 text-sm text-[#aaa]">Top {Math.min(3, group.positions.length)}: <span className="font-medium text-white">{group.topThreeShare.toFixed(1)}%</span> of priced value</p>
                <ul className="mt-4 space-y-3">
                  {group.positions.slice(0, 5).map((position) => (
                    <li key={position.symbol}>
                      <Link href={`/stock/${encodeURIComponent(position.symbol)}`} prefetch={false} className="flex flex-wrap items-center justify-between gap-2 text-sm hover:text-green-400">
                        <span className="font-medium">{position.symbol}</span>
                        <span className="tabular-nums">{position.share.toFixed(1)}%</span>
                      </Link>
                      <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#272727]">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(100, position.share))}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
                {group.positions.length > 5 && <p className="mt-3 text-xs text-[#aaa]">+{group.positions.length - 5} other listings</p>}
              </div>
            ))}
          </div>
        )}
        <p className="mt-4 text-xs text-[#999]">No FX conversion or other asset-class exposure is included. Listing concentration is descriptive, not a risk rating or recommendation.</p>
      </Panel>
    </>
  );
}
