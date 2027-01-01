import type { ReactNode } from "react";
import { ClientRoute } from "../ClientRoute";

// The watchlists page lives in the layout so loaded watchlists and the live-price connection survive tab (URL) changes.
export default function WatchlistsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ClientRoute route="watchlists" />
      {children}
    </>
  );
}