"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { signOutAndLeave } from "@/lib/auth/session";
import SearchModal from "@/components/Search/SearchModal";
import NotificationBell from "@/components/NotificationBell";
import { NAV_SECTIONS, navigation } from "@/components/navigation";
import { useCommunityUser } from "@/lib/community/client";
import { myProfileHref } from "@/lib/profileView";

export default function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const pathname = usePathname();
  // The full menu belongs to the page it was opened on: navigating closes it.
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const menuOpen = menuPath === pathname;

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuPath(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  // "More" is lit when the current page is one the top bar doesn't show.
  const inMore = navigation.some((item) => !item.primary && isActive(item.href));

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const logout = signOutAndLeave;
  // Your avatar and name open your public profile (or onboarding, until you pick a handle).
  const member = useCommunityUser();
  const profileHref = myProfileHref(member);

  const fullName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    "User";

  const avatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    null;

  return (
    <header className="sticky top-0 z-50 border-b border-[#222] bg-[#090e10]/95 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-2 px-3 sm:gap-4 sm:px-5">

        {/* Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40"
        >
          <Image
            src="/stocksphere-logo.png"
            alt="StockSphere"
            width={42}
            height={42}
            className="rounded-lg"
          />

          <div className="hidden sm:block">
            <div className="text-lg font-bold tracking-tight text-white">
  Stock<span className="text-green-500">Sphere</span>
</div>

            <div className="text-[10px] text-gray-400">
              Where Investors Think Together
            </div>
          </div>
        </Link>

        {/* Navigation: the main pages, then everything else under "More". */}
        <nav aria-label="Main" className="hidden min-w-0 items-center gap-0.5 xl:flex">
          {navigation.filter((item) => item.primary).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`shrink-0 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors hover:bg-[#1a1a1a] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
                isActive(item.href) ? "bg-emerald-400/10 text-emerald-300" : "text-[#c9c9c9]"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setMenuPath(menuOpen ? null : pathname)}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors hover:bg-[#1a1a1a] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
              menuOpen || inMore ? "bg-emerald-400/10 text-emerald-300" : "text-[#c9c9c9]"
            }`}
          >
            More <span aria-hidden="true" className="text-[10px]">{menuOpen ? "▲" : "▼"}</span>
          </button>
        </nav>

        <div className="min-w-0 flex-1" />

        {/* User */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <Link href="/research" prefetch={false} aria-label="StockSphere AI research" aria-current={isActive("/research") ? "page" : undefined} className="hidden h-10 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-400/20 aria-[current=page]:border-emerald-300 lg:flex sm:px-3">
            <span aria-hidden="true">✦</span><span>AI</span>
          </Link>
          <SearchModal />

          {user && <NotificationBell />}

          {user ? (
            <>
              <Link
                href={profileHref}
                aria-label="Your profile"
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/60 sm:gap-3"
              >
                {avatarUrl ? (
                  <Image unoptimized
                    src={avatarUrl}
                    alt={fullName}
                    width={38}
                    height={38}
                    className="h-[38px] w-[38px] rounded-full border border-[#222] object-cover"
                  />
                ) : (
                  <div className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[#222] bg-[#111] font-semibold text-green-500">
                    {fullName.charAt(0).toUpperCase()}
                  </div>
                )}

                <span className="hidden max-w-[120px] truncate text-sm font-semibold text-white hover:text-green-400 2xl:block">
                  {fullName}
                </span>
              </Link>

              <button
                onClick={logout}
                className="hidden rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 xl:inline-block"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg bg-green-500 px-3 py-2 sm:px-4 text-sm font-semibold text-black transition-colors hover:bg-green-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Login
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMenuPath(menuOpen ? null : pathname)}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#2a2a2a] text-white hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 xl:hidden"
          >
            <span aria-hidden="true" className="text-lg leading-none">{menuOpen ? "✕" : "☰"}</span>
          </button>
        </div>
      </div>

      {!menuOpen && (
        <nav aria-label="Shortcuts" className="flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain border-t border-white/5 px-3 py-1 xl:hidden">
          {navigation.filter(item => item.primary || item.href === "/research").map(item => (
            <Link key={item.href} href={item.href} prefetch={false}
              aria-current={isActive(item.href) ? "page" : undefined}
              className="shrink-0 rounded-lg px-3 py-3 text-sm font-medium text-gray-300 hover:bg-white/5 aria-[current=page]:bg-emerald-400/10 aria-[current=page]:text-emerald-300">
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      {menuOpen && (
        <nav id="site-menu" aria-label="All pages" className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-[#222] bg-black px-4 pb-4 pt-3 sm:px-5">
          <div className="mx-auto grid max-w-[1600px] gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {NAV_SECTIONS.map((section) => (
              <div key={section}>
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400">{section}</p>
                <ul className="grid grid-cols-1 gap-1 min-[360px]:grid-cols-2 sm:grid-cols-1">
                  {navigation.filter((item) => item.section === section).map((item) => (
                    <li key={item.href}>
                      <Link
                        prefetch={false}
                        href={item.href}
                        aria-current={isActive(item.href) ? "page" : undefined}
                        onClick={() => setMenuPath(null)}
                        className={`flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
                          isActive(item.href) ? "bg-emerald-400/10 text-emerald-300" : "text-[#c9c9c9]"
                        }`}
                      >
                        <span aria-hidden="true">{item.icon}</span>
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {user && (
            <Link
              href={profileHref}
              onClick={() => setMenuPath(null)}
              className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-[#222] py-2.5 text-sm font-semibold text-white hover:bg-[#1a1a1a] xl:hidden"
            >
              Your profile
            </Link>
          )}
          {user && (
            <button
              type="button"
              onClick={logout}
              className="mt-3 w-full rounded-lg border border-red-500/30 bg-red-500/10 py-2.5 text-sm font-semibold text-red-400 hover:bg-red-500 hover:text-white xl:hidden"
            >
              Logout
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
