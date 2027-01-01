"use client";

import { useEffect, useRef, useState } from "react";

import dynamic from "next/dynamic";

const SearchBox = dynamic(() => import("@/components/Search/SearchBox"), {
  loading: () => <p role="status" className="py-3 text-sm text-gray-300">Loading search…</p>,
});

/** Native modal: the top layer is not clipped by the sticky, blurred header. */
export default function SearchModal() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    // Focus immediately if the chunk is already cached; otherwise the
    // deferred input focuses itself when it mounts.
    dialog.querySelector("input")?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function close() {
    dialogRef.current?.close();
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search (Ctrl+K)"
        aria-haspopup="dialog"
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#222] bg-[#111] px-2.5 text-sm text-[#999] transition-colors hover:border-[#333] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40"
      >
        <span aria-hidden="true" className="text-lg">⌕</span>
        <span className="hidden xl:inline">Search</span>
        <kbd className="hidden rounded border border-[#2a2a2a] px-1 text-[10px] text-[#666] xl:inline">Ctrl K</kbd>
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          aria-label="Search instruments"
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-transparent px-3 pb-6 pt-[max(1rem,env(safe-area-inset-top))] text-white backdrop:bg-black/85 sm:px-4 sm:pt-[10vh]"
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="mx-auto w-full max-w-xl rounded-2xl border border-white/10 bg-[#090e10] p-3 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Search instruments</h2>
              <button type="button" onClick={close} className="flex h-11 min-w-11 items-center justify-center rounded-lg border border-white/10 px-3 text-sm text-gray-200 hover:bg-white/10" aria-label="Close search">✕</button>
            </div>
            <SearchBox variant="compact" inlineResults autoFocus onNavigate={close} />
            <p className="mt-3 hidden text-center text-xs text-gray-400 sm:block">↑ ↓ to move · Enter to open · Esc to close</p>
          </div>
        </dialog>
      )}
    </>
  );
}
