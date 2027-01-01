export type MainNavItemId = "dashboard" | "watchlists";

export interface MainNavItem {
  id: MainNavItemId;
  label: string;
  href: string;
}

export const MAIN_NAV_ITEMS: readonly MainNavItem[] = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard" },
  { id: "watchlists", label: "Watchlists", href: "/watchlists" },
];

/** The main navigation item the path belongs to (the item's path or a sub-path), or null (e.g. security pages). */
export function activeMainNavItem(pathname: string | null): MainNavItemId | null {
  if (!pathname) return null;
  const item = MAIN_NAV_ITEMS.find((candidate) => pathname === candidate.href || pathname.startsWith(`${candidate.href}/`));
  return item ? item.id : null;
}
