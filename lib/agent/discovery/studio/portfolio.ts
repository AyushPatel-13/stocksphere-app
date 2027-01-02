import type { DemoCompany } from "../engine";
export type DemoHolding = { id: string; weightPct: number };
export type SectorShock = Record<string, number>;
export const DEMO_PORTFOLIO: DemoHolding[] = [{id:"demo-a",weightPct:50},{id:"demo-b",weightPct:30},{id:"demo-c",weightPct:20}];
export const DEMO_SHOCKS: SectorShock = {Industrial:-12,Technology:-25,Consumer:-8,Services:-10};
export function portfolioEvidence(companies: DemoCompany[], holdings: DemoHolding[], shocks: SectorShock) {
  if (!holdings.length || holdings.length>20 || new Set(holdings.map(h=>h.id)).size!==holdings.length ||
      new Set(companies.map(c=>c.id)).size!==companies.length ||
      holdings.some(h=>!Number.isFinite(h.weightPct)||h.weightPct<=0||h.weightPct>100) ||
      Math.abs(holdings.reduce((s,h)=>s+h.weightPct,0)-100)>1e-8) return null;
  const rows = holdings.map(h=>{
    const company=companies.find(c=>c.id===h.id&&c.dataKind==="synthetic"&&c.businessType==="non-financial");
    if (!company) return null;
    const shock=Object.hasOwn(shocks,company.sector)?shocks[company.sector]:null;
    if (shock!==null&&(!Number.isFinite(shock)||shock< -100||shock>100)) return null;
    return {id:h.id,name:company.name,sector:company.sector,weightPct:h.weightPct,shock,contributionPp:shock===null?null:h.weightPct*shock/100};
  });
  if (rows.some(r=>r===null)) return null;
  const valid=rows.filter(r=>r!==null);
  const sectors = [...new Set(valid.map(r=>r.sector))].map(sector=>({sector,weightPct:valid.filter(r=>r.sector===sector).reduce((s,r)=>s+r.weightPct,0)})).sort((a,b)=>b.weightPct-a.weightPct);
  return {rows:valid,sectors,largestHoldingPct:Math.max(...holdings.map(h=>h.weightPct)),concentrationIndex:holdings.reduce((s,h)=>s+(h.weightPct/100)**2,0),
    stressPct:valid.some(r=>r.contributionPp===null)?null:valid.reduce((s,r)=>s+r.contributionPp!,0),
    coveredWeightPct:valid.filter(r=>r.shock!==null).reduce((s,r)=>s+r.weightPct,0),
    note:"Fictional allocation only; no holdings or account data accessed, no suggested weights or trades. Instantaneous hypothetical sector shocks, not a forecast, correlation model or VaR."};
}
