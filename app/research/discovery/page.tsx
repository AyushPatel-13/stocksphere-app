import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import DiscoveryLab from "@/components/Agent/DiscoveryLab";
import { discoveryDemoAvailable, discoveryModelPreviewEnabled } from "@/lib/agent/discovery/access";

export const metadata: Metadata = {
  title: "Multibagger Discovery — Synthetic Lab",
  robots: { index: false, follow: false },
};

export default async function DiscoveryPage() {
  await connection();
  if (!discoveryDemoAvailable()) notFound();
  return <DiscoveryLab allowModel={discoveryModelPreviewEnabled()} />;
}
