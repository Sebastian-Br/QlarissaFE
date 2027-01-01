# AGENTS Instructions

## Project Context

- **Purpose:** This is the Front-End of a financial research platform.
- **Framework:** Next.js App Router with React
- **Language:** TypeScript
- **Build/runtime:** Next.js Node.js server (`next dev`, `next build`, `next start`)
- **Routes:** `src/app/` owns `/`, `/login`, `/register`, `/dashboard`, `/security/[id]`, `/corrections` (data correction requests grouped by status), and `/corrections/[id]` (request detail with the discussion and revision trail).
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
* `src/components/security/charts/`: `PriceHistoryChart` (daily prices, log/linear, live-price date), `DividendPayoutChart` (dividend bars; also renders an ETF's `distributionEvents` with `title="Distributions"`). `ChartFrame.tsx` (surface, grid, tick and axis labels), `ChartHover.tsx` (crosshair, hover cards, point marker and the selected price/payout cards sharing one card shell with an `action` slot), `ChartSettings.tsx` (settings button and panel) are shared by both. Both charts select a point on click (marker plus selected card); `ChartReportButton` (the data-integrity `ShieldCheck`, a `data-chart-overlay` that stops pointer events) sits in the selected card when the chart gets an `onReportDataPoint`/`onReportPayout` callback. Keep `ChartHover.tsx` free of icon imports; its node test loads it without bundler resolution.
* The security price/total-return chart supports right-button hold-and-drag comparison from a highlighted point. Left-clicking while holding the right button locks a comparison until the next left-click (not a pan drag); otherwise it ends on release. Both endpoints show axis dots and upgrade to selection-style markers when locked. In-chart CAGR and absolute gain use chronological endpoints of the plotted series. The browser's right-click context menu is suppressed site-wide.
* `src/components/security/watchlist/`: star toggles, add-to-watchlist menu, create dialog, tracked-duration input. `WatchlistControls.tsx` composes them from the `useSecurityWatchlists` state.
* `src/components/security/details/`: `TypeSpecificDetails` dispatches to `StockDetails`, `EtfDetails`, `CryptoDetails`, `CurrencyPairDetails`. `DetailCard`/`Metric` and `DetailList` (`SplitsCard`) are the shared building blocks.
* `src/components/security/`: `SecurityHeader` (title, badges, `MarketStateTimeline` (latest observed exchange market state with an accessible hover/focus history chart; its per-device `chart.marketState.days` display setting defaults to 2 days, and `useMarketStateHistory` + `src/api/exchangeApi.ts` load the latest 10 observations, with times representing observations), watchlist controls, symbol), `BusinessSummary` (expandable text), `PriceSummary` (price, live status, non-blocking update indicator).
* `src/hooks/`: `useChartViewport` (zoom, pan, wheel), `useChartPointer` (hover, drag, click), `useLivePrices` (single-security SignalR subscription and unavailable timer), `useLivePriceSubscription` (multi-symbol SignalR subscription while enabled; reconciles symbol changes on one connection, used by `usePinnedWatchlists` and the watchlist page), `useSecurityWatchlists` (watchlist loading, star toggles, saves).
* `src/components/dashboard/`: `DashboardCanvas` (canvas of fixed grid items plus freely positioned pinned watchlists, edit mode), `WatchlistCard` (collapsed card with hover/focus/lock overlay expansion), `DockingGuides` (edit-mode borders, fixed elements, docking lines, drop target), `DashboardEditToolbar` (Customize/Save/Cancel/Auto-arrange). Fixed dashboard items mark their default-state footprint with `data-dashboard-obstacle`; only pinned watchlists are movable.
* Dashboard hooks: `usePinnedWatchlists` (pinned watchlist loading and live prices), `useDashboardGeometry` (canvas width and obstacle rectangles), `useDashboardLayout` (persisted layout, edit-mode draft, drag and keyboard nudging). `src/lib/dashboardLayout.ts` holds the pure layout math (borders, overlap, magnetic docking, auto-placement). Watchlist positions are stored per device profile in the `dashboard.layout` JSON display setting, not on the watchlist.
* `src/lib/formatting.ts`: number, date, and price formatters, and security type labels. `src/lib/livePrices.ts`: live-price type and merge into daily history. `src/lib/chart/`: `plot.ts` (chart coordinate space and hover anchors) and `timeAxis.ts` (calendar scale, year and month ticks, label collision rules).
* Pure calculations belong in `src/lib`, stateful behavior in `src/hooks`, and markup in components.
* Site-wide header: every signed-in page (dashboard, watchlists, security, corrections) renders `AppHeader` (`src/components/AppHeader.tsx`): logo, `MainNav` (Dashboard · Watchlists; the active item from `activeMainNavItem` in `src/lib/mainNav.ts` gets `aria-current="page"`), `SecuritySearch` (`src/components/search/`; known securities link to their page, unknown ones can be added) and `HeaderActions`. On narrow screens logo and actions share the first row and navigation and search wrap below. Pages have no back links; the shield leads to `/corrections` (there is no Corrections nav item).
* Watchlist page (`/watchlists`, `/watchlists/[id]`): `src/app/watchlists/layout.tsx` renders `src/components/Watchlists.tsx` so loaded watchlists and the live connection survive tab changes; the pages render nothing and the URL only selects the tab (`/watchlists` redirects to the first tab or shows the create empty state). `src/components/watchlists/`: `WatchlistTabs` (horizontally scrolling tab links, pinned first, then primary, secondary and the rest by name via `orderWatchlistTabs`; a "+" tab opens `CreateWatchlistDialog`), `WatchlistSettingsPanel` (rename, tracked period, type with the other holder of primary/secondary disabled, pin; shows the server's 400/409 `detail`), `DeleteWatchlistDialog`, `AddSecurityPicker` (searches known securities), `WatchlistSecurityTable`, `LiveColumnTraces`. The table always shows name and symbol, reference close (which carries the currency; there is no currency column), Live and Rise/fall. The icon-only live toggle (no tooltip) is the per-device `watchlists.livePrices` display setting (default off): off disables the Live and Rise/fall columns without subscribing; hovering or keyboard-focusing the toggle draws animated circuit traces (`src/lib/liveTrace.ts`) from `data-live-source` to the `data-live-column` headers and fills those columns, and hovering a disabled column (`data-disabled-column`) shows the uncoloured traces; while on, hovering or focusing the toggle shows the traces already filled (no build-up or column tint); on subscribes the active tab's symbols and shows the live price and rise/fall against `previousClosePrice` (like the dashboard cards), sortable by rise or fall; the table labels the change with its sign via `formatSignedPercent` (+1.25% / −0.07%), because `MovementSignal` alone prints the magnitude. Helpers live in `src/lib/watchlistPage.ts`. `src/api/watchlistApi.ts` throws `WatchlistRequestError` with the ProblemDetails message.
* Data corrections: `src/api/dataCorrectionApi.ts` and `src/models/DataCorrection.ts` cover the whole `api/DataCorrection` API (data points are identified by `kind` and date, without ids). `src/components/HeaderActions.tsx` holds the top-right header actions (`DataIntegrityButton`, then the placeholder `UserMenuButton`). `src/components/dataCorrection/`: `DataIntegrityButton` (shield link to `/corrections` with the update orbit) and `NotificationOrbit` (one glowing dot per update, at most 8 plus an "8+" badge; geometry in `src/lib/notificationOrbit.ts`). `useDataCorrectionUpdates` polls `UpdateSummary` every minute and on window focus; the dots show `notificationCount` = the user's own requests with updates (`updatedOwnRequestIds`) plus, for reviewers, pending requests they have never viewed (`unseenPendingRequestIds`); `describeNotifications` builds the tooltip text.
* Corrections overview (`src/components/DataCorrections.tsx`): `CorrectionGroupTabs` (Pending/Approved/Rejected/muted Withdrawn with counts and an update dot), `CorrectionRequestCard` ("New updates" pill for own updated requests, "New" pill for reviewers on unseen pending requests; whole card links to `/corrections/[id]`; the security link and upvote button sit above the card link), `CorrectionBadges`. `useCorrectionRequests` loads the list, toggles upvotes optimistically, and polls `ListStamp` every minute and on focus: when it differs from the loaded list (`listStampOfRequests`/`hasNewListActivity`) it shows the shared `NewActivityPill` instead of reloading; `useNow` ticks relative times. Grouping, sorting, titles and relative times live in `src/lib/dataCorrectionList.ts`.
* Correction detail (`src/components/DataCorrectionDetail.tsx`, `src/components/dataCorrection/detail/`): `CorrectionDetailHeader` (status, kind, security link, data point, requester, upvote, the revision's base vs. current/approved proposal via `DataPointComparison`, and for approved requests an "applied to the stored market data" note with `closedAt`), `RevisionForm` (shown when `canRevise`; `revisionDateError` rejects inline, like the server, a proposed date after the detail's `lastStoredDate` and, for additions, dates in `storedDataPointDates`), the message composer (`MessageField`: trimmed character counter against the detail's `maxMessageLength`), `CorrectionTrail` (messages and revision cards newest first, fix candidate/approved markers, reviewer flag toggle; each revision is compared with its `baseData`, the stored data point it was made against, labelled "Stored when revised" via `revisionBaseLabel` when that differs from the original; the server's per-revision `problem` is shown as "Cannot be applied as it is"), and `CorrectionDecisionDialogs` (Approve with the fix candidate pinned and an outcome preview; approving applies the revision to the stored market data, revisions with a `problem` are disabled with the reason, and a failed approval keeps the dialog open with the server's message via `runAction`'s `onFailure`; Reject with a required reason, Withdraw) on the shared `CorrectionDialog`. `useCorrectionDetail` loads the detail, marks it seen (then refreshes the header dots via `requestDataCorrectionUpdatesRefresh`), polls `ActivityStamp` every 20 s for the `NewActivityPill`, and reloads with a notice on 409. Trail order, approval ordering, diffs, message measuring and revision parsing live in `src/lib/dataCorrectionDetail.ts`.
* Reporting from charts: the security page opens `ReportDataDialog` (`src/components/dataCorrection/`) from the selected chart point: the history chart offers the stored daily price, a missing daily price, and the split of the date (or a missing split), the dividend chart (or an ETF's distributions chart) the selected payout or a missing payout. A selected live price that is not stored yet is out of scope: `isReportablePriceDate` hides the report symbol (`canReportDate` prop). Missing data points start at the selected date, which is editable; a date that already has a stored data point of that kind is rejected with the server's wording ("… is already stored for …; report it as a correction (update) instead"). Corrections cannot affect days after the security's last stored day (`lastStoredPriceDate` of the stored price history, the server's `PriceHistoryLastDataPointDate`): `buildNewCorrectionRequest` rejects a later reported date (form error) or proposed date (date field error) with the server's wording (`afterLastStoredDayMessage`). The dialog reuses `CorrectionValueFields`/`OperationChoice` (shared with `RevisionForm`), requires an explanation counted against `useCorrectionMessageLimit` (`DataCorrection/Settings`, default 1000 until loaded), creates the request, refreshes the update summary and opens `/corrections/[id]`. Targets and request building live in `src/lib/dataCorrectionReport.ts`. Prices, amounts and ratios are plain decimal text inputs (`inputMode="decimal"`, never number spinners): `parseDecimalInput` accepts a dot or comma without thousands separators, `formatDecimalInput` prefills without float artifacts, and `parseRevisionDraft` returns per-field errors shown below the inputs. Split ratios (field type `ratio`) accept "N:M" (new:old shares, so "2:1" → 2 and the reverse split "1:10" → 0.1, matching the stored yfinance ratios) or a decimal via `parseSplitRatioInput`; `formatSplitRatio` shows them as "N:M" when small whole numbers express them exactly (prefill, comparison, stored values). Requests are not created from the splits table. Approved corrections are applied by the server; the client only shows the result.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
