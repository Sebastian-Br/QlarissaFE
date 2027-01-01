"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ListChecks } from "lucide-react";
import { HeaderActions } from "@/components/HeaderActions";
import { SecuritySearch } from "@/components/search/SecuritySearch";
import { activeMainNavItem, MAIN_NAV_ITEMS, type MainNavItemId } from "@/lib/mainNav";

const NAV_ICONS: Record<MainNavItemId, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  watchlists: ListChecks,
};

/** The horizontal main navigation (Dashboard · Watchlists) with the current section highlighted. */
export function MainNav({ className = "" }: { className?: string }) {
  const active = activeMainNavItem(usePathname());
  return (
    <nav aria-label="Main" className={className}>
      <ul className="flex items-center gap-1 rounded-xl border border-sky-200/10 bg-slate-900/50 p-1 shadow-lg shadow-slate-950/20">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.id];
          const isActive = item.id === active;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  isActive
                    ? "bg-sky-400/15 text-sky-100 shadow-[inset_0_0_0_1px_rgba(125,211,252,0.35),0_0_18px_-6px_rgba(56,189,248,0.7)]"
                    : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
                }`}
              >
                <Icon size={16} aria-hidden="true" className={isActive ? "text-sky-300" : ""} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The header of every signed-in page: logo, main navigation and security search on one line, then data corrections and
 * the user menu. On narrow screens logo and actions share the first row; navigation and search wrap below.
 */
export function AppHeader() {
  return (
    <header className="relative z-20 flex flex-wrap items-center gap-x-6 gap-y-4 border-b border-sky-100/10 pb-6 lg:flex-nowrap">
      <Link
        href="/dashboard"
        className="order-1 shrink-0 rounded-lg text-2xl font-bold tracking-tight text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
      >
        Qlarissa<span className="text-sky-400">.</span>
      </Link>
      <HeaderActions className="order-2 ml-auto shrink-0 lg:order-4 lg:ml-0" />
      <MainNav className="order-3 shrink-0 lg:order-2" />
      <SecuritySearch className="order-4 min-w-[min(100%,18rem)] flex-1 lg:order-3 lg:max-w-4xl lg:mx-auto" />
    </header>
  );
}
