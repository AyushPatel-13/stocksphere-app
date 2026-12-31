import type { Metadata } from "next";
import ResearchWorkspace from "@/components/Agent/ResearchWorkspace";

export const metadata: Metadata = {
  title: "AI Research",
  description: "Research companies, compare stocks and understand market moves with StockSphere AI.",
};

export default function ResearchPage() {
  return <ResearchWorkspace />;
}
