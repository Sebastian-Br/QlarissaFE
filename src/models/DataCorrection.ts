/**
 * Data correction requests (backend: api/DataCorrection). Daily prices, dividend payouts and splits are identified by
 * their date within a security, so correction data points carry no id.
 */

export type CorrectionKind = "dailyPrice" | "dividendPayout" | "split";

export type CorrectionOperation = "add" | "update" | "delete";

export type CorrectionStatus = "pending" | "approved" | "approvedWithChanges" | "rejected" | "withdrawn";

/** Dates are ISO "yyyy-MM-dd" strings, as sent by the backend. */
export interface CorrectionDailyPrice {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  average: number;
}

export interface CorrectionDividendPayout {
  payoutDate: string;
  payoutAmount: number;
}

export interface CorrectionSplit {
  date: string;
  splitRatio: number;
}

export interface CorrectionDataByKind {
  dailyPrice: CorrectionDailyPrice;
  dividendPayout: CorrectionDividendPayout;
  split: CorrectionSplit;
}

/** A user who took part in a request. Deleted accounts have isDeleted true and no display name. */
export interface CorrectionParticipant {
  displayName: string | null;
  isDeleted: boolean;
  isCurrentUser: boolean;
}

export interface CorrectionRequestSummary {
  id: number;
  kind: CorrectionKind;
  dataPointDate: string;
  /** The operation of the latest revision, i.e. what the request currently suggests. */
  operation: CorrectionOperation;
  status: CorrectionStatus;
  securityId: number;
  securityName: string;
  securitySymbol: string;
  requester: CorrectionParticipant;
  /** UTC ISO timestamps. */
  openedAt: string;
  lastActivityAt: string;
  closedAt: string | null;
  upvoteCount: number;
  hasUpvoted: boolean;
  messageCount: number;
  /** True for the current user's own requests that someone else changed since the user last viewed them. */
  hasUpdates: boolean;
}

export interface CorrectionRevision<TData> {
  number: number;
  author: CorrectionParticipant;
  isByRequester: boolean;
  createdAt: string;
  operation: CorrectionOperation;
  /** Null for a deletion. */
  proposedData: TData | null;
  /**
   * The stored data point the revision was made against (the original for revision 1); null for a missing data point.
   * It differs from the original when the stored data changed in between, e.g. after a split rescaled it.
   */
  baseData?: TData | null;
  /** For a pending request: why the revision cannot be applied (approved) as it is now; null if it can. */
  problem?: string | null;
}

export interface CorrectionMessage {
  id: number;
  author: CorrectionParticipant;
  createdAt: string;
  text: string;
}

export interface CorrectionPermissions {
  canPostMessage: boolean;
  canRevise: boolean;
  canWithdraw: boolean;
  /** May flag a fix candidate, approve or reject. */
  canReview: boolean;
  canUpvote: boolean;
}

interface CorrectionRequestDetailBase<K extends CorrectionKind> {
  kind: K;
  id: number;
  securityId: number;
  securityName: string;
  securitySymbol: string;
  dataPointDate: string;
  status: CorrectionStatus;
  requester: CorrectionParticipant;
  openedAt: string;
  lastActivityAt: string;
  closedAt: string | null;
  closedBy: CorrectionParticipant | null;
  fixCandidateRevisionNumber: number | null;
  approvedRevisionNumber: number | null;
  upvoteCount: number;
  hasUpvoted: boolean;
  /** Oldest first. */
  messages: CorrectionMessage[];
  permissions: CorrectionPermissions;
  /** The longest message (after trimming) the server accepts. */
  maxMessageLength: number;
  /** The stored data point when the request was opened; null for a missing data point. */
  original: CorrectionDataByKind[K] | null;
  /**
   * For a pending addition, the dates that already have a stored data point of this kind (sent only to users who may
   * revise), so the revision form can reject them inline like the server does; null otherwise.
   */
  storedDataPointDates?: string[] | null;
  /**
   * For a pending request: the security's last stored day. Corrections cannot affect later days (neither the reported nor a
   * proposed date); null for closed requests.
   */
  lastStoredDate?: string | null;
  /** Oldest first; revision 1 is the requester's initial proposal. */
  revisions: CorrectionRevision<CorrectionDataByKind[K]>[];
}

export type CorrectionRequestDetail = {
  [K in CorrectionKind]: CorrectionRequestDetailBase<K>;
}[CorrectionKind];

/**
 * Opens a request. dataPointDate identifies the disputed data point: for an update or deletion, the date of the stored
 * data point (the proposed data may have another date, e.g. to correct a split's date). For an addition (for example a
 * missing split at a date the user chose), it must equal the date of the proposed data. Proposed data is omitted for a
 * deletion.
 */
export type NewCorrectionRequest = {
  [K in CorrectionKind]: {
    kind: K;
    securityId: number;
    dataPointDate: string;
    operation: CorrectionOperation;
    explanation: string;
    proposedData?: CorrectionDataByKind[K] | null;
  };
}[CorrectionKind];

/** A new version of the suggested fix; the kind must match the request. The proposed data may have another date. */
export type CorrectionRevisionProposal = {
  [K in CorrectionKind]: {
    kind: K;
    operation: CorrectionOperation;
    proposedData?: CorrectionDataByKind[K] | null;
  };
}[CorrectionKind];

export interface CorrectionUpdateSummary {
  /** The number of dots in the header: updated own requests plus unseen pending requests. */
  notificationCount: number;
  /** The user's own requests that someone else changed since the user last viewed them. */
  updatedOwnRequestCount: number;
  updatedOwnRequestIds: number[];
  /** Reviewers only (always empty otherwise): pending requests of other users the reviewer has never viewed. */
  unseenPendingRequestCount: number;
  unseenPendingRequestIds: number[];
}

/** A cheap fingerprint of the request list; when it changes, the list has new requests or activity. */
export interface CorrectionListStamp {
  requestCount: number;
  lastActivityAt: string | null;
}

export interface CorrectionSettings {
  /** The longest message (after trimming) the server accepts. */
  maxMessageLength: number;
}
