"use client";

import dynamic from "next/dynamic";

const UserLogin = dynamic(() => import("@/components/UserLogin"), {
  ssr: false,
});
const UserRegistration = dynamic(
  () => import("@/components/UserRegistration"),
  { ssr: false },
);
const Dashboard = dynamic(() => import("@/components/Dashboard"), {
  ssr: false,
});
const SecurityDetail = dynamic(
  () => import("@/components/SecurityDetail"),
  { ssr: false },
);

const Watchlists = dynamic(() => import("@/components/Watchlists"), {
  ssr: false,
});

const DataCorrections = dynamic(() => import("@/components/DataCorrections"), {
  ssr: false,
});
const DataCorrectionDetail = dynamic(() => import("@/components/DataCorrectionDetail"), {
  ssr: false,
});

export type ClientRouteName = "login" | "register" | "dashboard" | "security" | "corrections" | "correction" | "watchlists";

export function ClientRoute({ route }: { route: ClientRouteName }) {
  switch (route) {
    case "login":
      return <UserLogin />;
    case "register":
      return <UserRegistration />;
    case "dashboard":
      return <Dashboard />;
    case "security":
      return <SecurityDetail />;
    case "corrections":
      return <DataCorrections />;
    case "correction":
      return <DataCorrectionDetail />;
    case "watchlists":
      return <Watchlists />;
  }
}
