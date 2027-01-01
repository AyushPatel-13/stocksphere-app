import { ingestVital } from "@/lib/performance/ingestion";

export function POST(request: Request) {
  return ingestVital(request);
}
