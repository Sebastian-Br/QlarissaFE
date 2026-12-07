export const MarketState = {
  PrePre: "PREPRE",
  Pre: "PRE",
  Regular: "REGULAR",
  Post: "POST",
  PostPost: "POSTPOST",
  Closed: "CLOSED",
} as const;

export type MarketState = (typeof MarketState)[keyof typeof MarketState];

/** A state seen by the poller. observedAtUtc is when it was observed, not necessarily when the exchange changed state. */
export interface MarketStateObservation {
  id: number;
  state: MarketState;
  observedAtUtc: string;
}
