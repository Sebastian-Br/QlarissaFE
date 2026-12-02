"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getGraphSettings } from "@/api/settingsApi";
import { GraphSettingsStore } from "@/lib/graphSettingsStore";
import type { GraphDataSource } from "@/models/GraphSettings";

const GraphSettingsContext = createContext<GraphSettingsStore | null>(null);

/** Loads the graph settings of every given data source in a single request for the charts below it. */
export function GraphSettingsProvider({
  dataSources,
  children,
}: {
  dataSources: readonly GraphDataSource[];
  children: ReactNode;
}) {
  const [store] = useState(() => new GraphSettingsStore());
  const key = dataSources.join(",");

  useEffect(() => {
    const controller = new AbortController();
    void store.load(key ? key.split(",").map(Number) as GraphDataSource[] : [], getGraphSettings, controller.signal);
    return () => controller.abort();
  }, [store, key]);

  return <GraphSettingsContext.Provider value={store}>{children}</GraphSettingsContext.Provider>;
}

export function useGraphSettingsStore(): GraphSettingsStore {
  const store = useContext(GraphSettingsContext);
  if (!store) throw new Error("useGraphSettings requires a GraphSettingsProvider.");
  return store;
}
