export interface WatchlistMinimal {
  id: number;
  name: string;
  isPrimary: boolean;
  isSecondary: boolean;
  isPinned: boolean;
  trackedChangeDurationTradingDays: number;
}
