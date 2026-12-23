"use client";

import Link from "next/link";

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main role="alert" className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-2xl font-semibold">This page couldn’t load</h1>
      <p className="my-4 text-gray-300">Try again or return to the market overview.</p>
      <button onClick={reset} className="mr-5 rounded-lg bg-emerald-300 px-4 py-3 font-semibold text-black">Try again</button>
      <Link href="/" className="underline">Go home</Link>
    </main>
  );
}
