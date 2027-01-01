"use client";

import dynamic from "next/dynamic";

/** Keep the transcript renderer and panel bundle off the initial route until
 * someone actually opens the chat. Both launchers share the same chunk. */
const DeferredAgentPanel = dynamic(() => import("./AgentPanel"), {
  loading: () => (
    <p role="status" className="fixed bottom-4 right-4 z-50 rounded-xl border border-[#333] bg-[#111] p-4 text-sm text-gray-200">
      Opening StockSphere AI…
    </p>
  ),
});

export default DeferredAgentPanel;
