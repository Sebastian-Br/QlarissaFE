# AGENTS Instructions

## Project Context

- **Purpose:** This is the Front-End of a financial research platform.
- **Framework:** Next.js App Router with React
- **Language:** TypeScript
- **Build/runtime:** Next.js Node.js server (`next dev`, `next build`, `next start`)
- **Routes:** `src/app/` owns `/`, `/login`, `/register`, `/dashboard`, and `/security/[id]`.
- **Rendering:** All application screens are loaded through `src/app/ClientRoute.tsx` with `next/dynamic` and `ssr: false`; preserve this client-only UI boundary. Next.js still serves routes, metadata, assets, and client bundles.
- **API configuration:** `NEXT_PUBLIC_API_BASE_URL` is exposed in the browser bundle by Next.js; keep it limited to the API base URL, never secrets. Retain the existing API paths, request payloads, and JWT localStorage behavior.
- **Project-specific vocabulary:** "Security" generally refers to a financial security.
A data point generally refers to a point in the daily price history graph, containing Open/Close/High/Low/Average values. 
- **Back-End:** The Back-End is an ASP.NET Core Server outside this repository.
When presented with a Back-End DTO, keep in mind that it will be serialized in camelCase.
When presented with an endpoint, keep in mind that "Async" suffixes are not part of the route.

## User Interface

* UI elements such as buttons should give the user clear visual feedback when hovered, including a subtle glow or highlight.
* Interactive elements should have clear hover, focus, active, and disabled states.
* Use smooth transitions for hover and state changes; avoid abrupt visual changes.
* Maintain consistent spacing, typography, colors, border radii, shadows, and interaction patterns throughout the UI.
* Ensure interactive elements have accessible keyboard focus states.
* Preserve responsive behavior across desktop, tablet, and mobile layouts.

## Components

* Prefer reusable components over duplicating UI patterns where reuse is meaningful.
* Prefer organizing reusable components into classes and files to reduce cognitive complexity.

## Styling

* Generally consider Tailwind CSS.
* Follow the existing design system and visual language before introducing new styles.
* Avoid hard-coded values when an existing project token or variable provides the same value.

## Responsiveness

* Avoid fixed dimensions that can cause overflow or broken layouts.
* Generally organize UI elements such that they avoid obstructing each other.
* Verify that text, buttons, navigation, and content remain usable at smaller viewport sizes.

## Code Quality

* Make the smallest reasonable change needed to complete the task.
* Preserve existing functionality unless the task explicitly requires changing it.
* Keep code readable and maintainable.

## Code Organization

- `src/app/`: App Router route entries and the shared root layout/global stylesheet.
- `src/components/`: interactive login, registration, dashboard, and security-detail experiences. Route navigation uses `next/link` and `next/navigation`.
* `src/components/SecurityDetail.tsx`: security page. Owns route params, the security load effect, and the update action; composes the modules below.
* `src/components/security/charts/`: `PriceHistoryChart` (daily prices, log/linear, live-price date), `DividendPayoutChart` (dividend bars). `ChartFrame.tsx` (surface, grid, tick and axis labels), `ChartHover.tsx` (crosshair and hover cards), `ChartSettings.tsx` (settings button and panel) are shared by both.
* The security price/total-return chart supports right-button hold-and-drag comparison from a highlighted point. Left-clicking while holding the right button locks a comparison until the next left-click (not a pan drag); otherwise it ends on release. Both endpoints show axis dots and upgrade to selection-style markers when locked. In-chart CAGR and absolute gain use chronological endpoints of the plotted series. The browser's right-click context menu is suppressed site-wide.
* `src/components/security/watchlist/`: star toggles, add-to-watchlist menu, create dialog, tracked-duration input. `WatchlistControls.tsx` composes them from the `useSecurityWatchlists` state.
* `src/components/security/details/`: `TypeSpecificDetails` dispatches to `StockDetails`, `EtfDetails`, `CryptoDetails`, `CurrencyPairDetails`. `DetailCard`/`Metric` and `DetailList` (`SplitsCard`) are the shared building blocks.
* `src/components/security/`: `SecurityHeader` (title, badges, `MarketStateTimeline` (latest observed exchange market state with an accessible hover/focus history chart; its per-device `chart.marketState.days` display setting defaults to 2 days, and `useMarketStateHistory` + `src/api/exchangeApi.ts` load the latest 10 observations, with times representing observations), watchlist controls, symbol), `BusinessSummary` (expandable text), `PriceSummary` (price, live status, non-blocking update indicator).
* `src/hooks/`: `useChartViewport` (zoom, pan, wheel), `useChartPointer` (hover, drag, click), `useLivePrices` (SignalR subscription and unavailable timer), `useSecurityWatchlists` (watchlist loading, star toggles, saves).
* `src/components/dashboard/`: `DashboardCanvas` (canvas of fixed grid items plus freely positioned pinned watchlists, edit mode), `WatchlistCard` (collapsed card with hover/focus/lock overlay expansion), `DockingGuides` (edit-mode borders, fixed elements, docking lines, drop target), `DashboardEditToolbar` (Customize/Save/Cancel/Auto-arrange). Fixed dashboard items mark their default-state footprint with `data-dashboard-obstacle`; only pinned watchlists are movable.
* Dashboard hooks: `usePinnedWatchlists` (pinned watchlist loading and live prices), `useDashboardGeometry` (canvas width and obstacle rectangles), `useDashboardLayout` (persisted layout, edit-mode draft, drag and keyboard nudging). `src/lib/dashboardLayout.ts` holds the pure layout math (borders, overlap, magnetic docking, auto-placement). Watchlist positions are stored per device profile in the `dashboard.layout` JSON display setting, not on the watchlist.
* `src/lib/formatting.ts`: number, date, and price formatters, and security type labels. `src/lib/livePrices.ts`: live-price type and merge into daily history. `src/lib/chart/`: `plot.ts` (chart coordinate space and hover anchors) and `timeAxis.ts` (calendar scale, year and month ticks, label collision rules).
* Pure calculations belong in `src/lib`, stateful behavior in `src/hooks`, and markup in components.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
