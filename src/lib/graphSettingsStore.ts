import type { GraphDataSource, GraphSettings } from "@/models/GraphSettings";

export type GraphSettingsLoadState = "loading" | "ready" | "error";

type Fetcher = (
  dataSources: readonly GraphDataSource[],
  signal: AbortSignal,
) => Promise<GraphSettings[]>;

/**
 * Holds the graph settings a page loads once for all of its charts. It is owned by
 * one page instance (never module-global), so nothing is shared across accounts,
 * and `record` keeps the snapshot current with saves so late-mounting charts do
 * not hydrate from stale data.
 */
export class GraphSettingsStore {
  private state: GraphSettingsLoadState = "loading";
  private readonly settings = new Map<GraphDataSource, GraphSettings>();
  private readonly listeners = new Set<() => void>();
  private generation = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getState = (): GraphSettingsLoadState => this.state;

  get(dataSource: GraphDataSource): GraphSettings | undefined {
    return this.settings.get(dataSource);
  }

  record(setting: GraphSettings) {
    this.settings.set(setting.dataSource, setting);
  }

  async load(
    dataSources: readonly GraphDataSource[],
    fetcher: Fetcher,
    signal: AbortSignal,
  ) {
    const generation = ++this.generation;
    this.settings.clear();
    this.setState("loading");
    try {
      const loaded = await fetcher(dataSources, signal);
      if (signal.aborted || generation !== this.generation) return;
      for (const setting of loaded) this.settings.set(setting.dataSource, setting);
      this.setState("ready");
    } catch (error) {
      if (signal.aborted || generation !== this.generation) return;
      console.error("Unable to load typed graph settings.", error);
      this.setState("error");
    }
  }

  private setState(state: GraphSettingsLoadState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
