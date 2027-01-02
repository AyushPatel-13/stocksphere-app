export type DocumentTopic = "growth" | "cash" | "risk" | "guidance";
export type SyntheticDocument = { id: string; companyId: string; dataKind: "synthetic"; type: "annual-report" | "earnings-call"; publishedOn: string; body: string; sections: { topic: DocumentTopic; quote: string }[] };
export const DOCUMENTS: SyntheticDocument[] = [
  {id:"A-annual",companyId:"demo-a",dataKind:"synthetic",type:"annual-report",publishedOn:"2026-06-30",
    body:"The fictional business expanded capacity during the year. Inventory increased as new facilities were commissioned. Management identified customer concentration as a risk.",
    sections:[{topic:"growth",quote:"The fictional business expanded capacity during the year."},{topic:"cash",quote:"Inventory increased as new facilities were commissioned."},{topic:"risk",quote:"Management identified customer concentration as a risk."}]},
  {id:"A-call",companyId:"demo-a",dataKind:"synthetic",type:"earnings-call",publishedOn:"2026-08-12",
    body:"Management expects demand to remain uneven. This is a hypothetical management statement, not a verified forecast. The commissioning schedule remains uncertain.",
    sections:[{topic:"guidance",quote:"Management expects demand to remain uneven."},{topic:"risk",quote:"The commissioning schedule remains uncertain."}]},
  {id:"C-annual",companyId:"demo-c",dataKind:"synthetic",type:"annual-report",publishedOn:"2026-06-30",
    body:"The fictional business reported higher inventory requirements. Management identified refinancing risk. No reliable timing for a cash recovery was provided.",
    sections:[{topic:"cash",quote:"The fictional business reported higher inventory requirements."},{topic:"risk",quote:"Management identified refinancing risk."},{topic:"guidance",quote:"No reliable timing for a cash recovery was provided."}]},
  {id:"A-future",companyId:"demo-a",dataKind:"synthetic",type:"earnings-call",publishedOn:"2027-01-15",
    body:"This fictional future statement must not be visible before publication.",sections:[{topic:"guidance",quote:"This fictional future statement must not be visible before publication."}]},
];
const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const TOPICS = new Set<DocumentTopic>(["growth","cash","risk","guidance"]);
/** Curated excerpts only, not a parser for arbitrary uploads or a generated summary. */
export function documentEvidence(documents: SyntheticDocument[], companyId: string, cutoff: string, topic: DocumentTopic | "all") {
  if (!validDay(cutoff) || (topic !== "all" && !TOPICS.has(topic))) return [];
  const ids = new Set<string>();
  const duplicates = new Set<string>();
  for (const d of documents) { if (ids.has(d.id)) duplicates.add(d.id); ids.add(d.id); }
  return documents.filter(d => d.companyId === companyId && d.dataKind === "synthetic" && !duplicates.has(d.id) && validDay(d.publishedOn) && d.publishedOn <= cutoff)
    .flatMap(d => d.sections.flatMap((section,i) => {
      const start = d.body.indexOf(section.quote);
      if (!TOPICS.has(section.topic) || (topic !== "all" && section.topic !== topic) || !section.quote.trim() || start < 0 || d.body.indexOf(section.quote,start+1) !== -1) return [];
      return [{ id: `${d.id}:${i}`, documentId:d.id, type:d.type, publishedOn:d.publishedOn, topic:section.topic, excerpt:section.quote, start, end: start+section.quote.length,
        classification:section.topic === "guidance" ? "Fictional management statement, not verified outcome" : "Fictional source excerpt" }];
    }));
}
