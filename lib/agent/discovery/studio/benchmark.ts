import { getResearchReport, validateClaimOrder } from "../research";
import { evaluateCompany } from "../engine";
import { DEMO_COMPANIES, SNAPSHOT } from "../fixtures";
import { runBacktest, SYNTHETIC_BACKTEST } from "./backtest";
import { stressCompany, SCENARIOS } from "./scenario";
import { documentEvidence, DOCUMENTS } from "./documents";
import { portfolioEvidence, DEMO_PORTFOLIO, DEMO_SHOCKS } from "./portfolio";
import { sectorEvidence, PEER_UNIVERSE } from "./sector";

/** Fixed, published expected results for deterministic regression only.
 * Does not represent accuracy on real securities or a language model. */
export function runStudioBenchmark() {
  const a=getResearchReport("demo-a","baseline","balanced")!;
  const ids=a.claims.map(c=>c.id);
  const scenarios = [
    {name:"Known revenue CAGR (2 decimal places)", expected:21.64, actual:evaluateCompany(DEMO_COMPANIES[0],SNAPSHOT,"baseline").metrics.find(m=>m.key==="revenueGrowth")?.value},
    {name:"Downside revenue",expected:144,actual:stressCompany(DEMO_COMPANIES[0],SCENARIOS.downside)?.rows[0].stressed},
    {name:"First-period available signal only",expected:"demo-a",actual:runBacktest(SYNTHETIC_BACKTEST)?.steps[0].selected.join(",")},
    {name:"Future call excluded",expected:false,actual:documentEvidence(DOCUMENTS,"demo-a",SNAPSHOT,"all").some(d=>d.documentId==="A-future")},
    {name:"Small peer sample suppresses earnings multiple median",expected:null,actual:sectorEvidence(PEER_UNIVERSE,"demo-a")?.metrics.find(m=>m.metric==="earningsMultiple")?.peerMedian},
    {name:"Hypothetical portfolio shock",expected:-15.1,actual:portfolioEvidence(DEMO_COMPANIES,DEMO_PORTFOLIO,DEMO_SHOCKS)?.stressPct},
    {name:"Exact evidence permutation accepted",expected:true,actual:validateClaimOrder(JSON.stringify({claimIds:ids.slice().reverse()}),a)!==null},
    {name:"Omitted evidence rejected",expected:null,actual:validateClaimOrder(JSON.stringify({claimIds:ids.slice(1)}),a)},
    {name:"Fabricated evidence rejected",expected:null,actual:validateClaimOrder(JSON.stringify({claimIds:["fabricated",...ids.slice(1)]}),a)},
    {name:"Additional model prose rejected",expected:null,actual:validateClaimOrder(JSON.stringify({claimIds:ids,answer:"Unsupported claim"}),a)},
  ];
  return scenarios.map(c=>({...c,pass:typeof c.expected==="number"&&typeof c.actual==="number"?Math.abs(c.expected-c.actual)<1e-8:Object.is(c.expected,c.actual)}));
}
