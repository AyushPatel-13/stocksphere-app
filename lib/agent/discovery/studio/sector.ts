import { evaluateCompany, METRICS, type DemoCompany } from "../engine";
import { DEMO_COMPANIES, SNAPSHOT } from "../fixtures";
// Same-period fictional industrial comparator, not a real listed company.
const industrialPeer: DemoCompany = {
  id:"demo-g", name:"Example G — Industrial peer", sector:"Industrial", dataKind:"synthetic", businessType:"non-financial", reportingCurrency:"INR",
  filings:[2023,2024,2025,2026].map((year,i)=>({fiscalEnd:`${year}-03-31`,availableOn:`${year}-06-30`,
    values:{revenue:[100,108,121,140][i],netIncome:[9,10,11,14][i],operatingIncome:i===3?25:null,freeCashFlow:i===3?12:null,operatingCashFlow:i===3?18:null,totalDebt:i===3?30:null,cash:i===3?10:null}})),
  marketCap:{amount:350,currency:"INR",observedOn:"2026-12-30",availableOn:"2026-12-30"},
};
export const PEER_UNIVERSE = [...DEMO_COMPANIES,industrialPeer];
const median = (xs: number[]) => { const s = xs.slice().sort((a,b)=>a-b); const m = Math.floor(s.length/2); return s.length%2?s[m]:(s[m-1]+s[m])/2; };
export function sectorEvidence(companies: DemoCompany[], selectedId: string, snapshot = SNAPSHOT) {
  const selected = companies.find(c=>c.id===selectedId);
  if (!selected || selected.dataKind!=="synthetic" || selected.businessType!=="non-financial" || new Set(companies.map(c=>c.id)).size!==companies.length) return null;
  const subject = evaluateCompany(selected,snapshot,"baseline");
  const peers = companies.filter(c=>c.id!==selected.id && c.dataKind==="synthetic" && c.businessType==="non-financial" && c.sector===selected.sector && c.reportingCurrency===selected.reportingCurrency)
    .map(c=>evaluateCompany(c,snapshot,"baseline"));
  const metrics = METRICS.map(m=>{
    const own = subject.metrics.find(x=>x.key===m.key)?.value ?? null;
    const comparable = peers.filter(p=>subject.fiscalEnd!==null && p.fiscalEnd===subject.fiscalEnd &&
      (!(m.key==="revenueGrowth" || m.key==="profitGrowth") || (subject.growthFrom!==null && p.growthFrom===subject.growthFrom)) &&
      (m.key!=="earningsMultiple" || (subject.valuationObservedOn!==null && p.valuationObservedOn===subject.valuationObservedOn)));
    const values = comparable.map(p=>p.metrics.find(x=>x.key===m.key)?.value ?? null).filter((v):v is number=>v!==null && Number.isFinite(v));
    return {metric:m.key,label:m.label,unit:m.unit,own,peerMedian:values.length>=2?median(values):null,coverage:values.length,possiblePeers:peers.length};
  });
  return { sector:selected.sector, company:selected.name, snapshot, peerNames:peers.map(p=>p.name), metrics,
    note:"At least two comparable peers required for a median. Tiny fictional sample; not a market or industry benchmark. No ranking or investment conclusion." };
}
