import type { Metadata } from "next";
import { connection } from "next/server";
import { discoveryDemoAvailable } from "@/lib/agent/discovery/access";
import ResearchWorkspace from "@/components/Agent/ResearchWorkspace";

export const metadata: Metadata = {
  title: "AI Research",
  description: "Research companies, compare stocks and understand market moves with StockSphere AI.",
};

export default async function ResearchPage() {
  await connection();
  return <ResearchWorkspace showDiscoveryDemo={discoveryDemoAvailable()} />;
}
