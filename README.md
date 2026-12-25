# Qlarissa Frontend

The Qlarissa frontend is a React and TypeScript application built with the Next.js App Router. All application screens are loaded client-side without server-rendering the UI, so browser-local JWT authentication, SignalR live prices, chart controls, and watchlist behavior continue to run in the browser. The Next.js Node.js server still handles routing and serves the application assets and JavaScript bundles.

## Requirements

- Node.js 20.9 or later
- npm

## Configuration

Set `NEXT_PUBLIC_API_BASE_URL` in `.env` to the backend base URL. This public environment variable is embedded in the browser bundle by Next.js and must contain only the API base URL, never a secret.

The API uses `application/problem+json` for errors. Account and settings requests use the problem messages, while security updates map HTTP statuses and known problem codes to fixed user-facing messages. Legacy text errors remain supported during rollout.

## Development

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The backend development CORS allowlist permits this exact origin by default. For a different frontend origin, set the backend configuration key `Cors__AllowedOrigins__0` to that exact origin (for example, `https://app.example.com`). Do not use wildcard origins.

## Production

```sh
npm run lint
npm run build
npm start
```

`npm start` runs the standard Next.js Node.js server and serves the production build.

## Routes

- `/` and `/login` — sign in
- `/register` — account registration
- `/dashboard` — dashboard and security search
- `/security/[id]` — security details, charts, live prices, and watchlists

Live prices can append a newer chart point, but do not modify existing price or total-return points.

The growth distribution below the security chart uses the selected price or total-return series. Each observed start is paired with the first observation on or after its calendar window anniversary, and CAGR uses the actual elapsed days. Five-percentage-point buckets are lower-inclusive and upper-exclusive. Growth-axis labels mark every bucket boundary and turn vertical instead of overflowing when the plot is narrow; only if even vertical labels would overlap are some labels skipped (every boundary keeps its tick). The likelihood axis scales with the data so bar heights can be compared with the density curve. Hovering a bar shows its likelihood with the percent sign below the number, inside the bar if it fits or just above it otherwise. A dashed line marks the arithmetic mean of the rolling CAGR observations. The chart's window, Gaussian KDE bandwidth (in percentage points), bucket visibility, and optional zoom synchronization are saved per device profile and shared across all securities. Without zoom synchronization, it uses the loaded date range; graph date bounds can limit the data loaded from the server.
