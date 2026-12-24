import type {
  CorrectionListStamp,
  CorrectionRequestDetail,
  CorrectionRequestSummary,
  CorrectionRevisionProposal,
  CorrectionSettings,
  CorrectionUpdateSummary,
  NewCorrectionRequest,
} from "@/models/DataCorrection";
import { authenticatedFetch } from "./authenticatedFetch";
import { readApiFailure } from "./problemDetails";
import { sharedRequest } from "./sharedRequest";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const ROUTE = `${BASE_URL}/api/DataCorrection`;

/**
 * A failed data correction call. The status tells why: 400 invalid input, 403 not allowed, 404 unknown request or
 * security, 409 the request is closed or someone else changed it (reload and retry).
 */
export class DataCorrectionApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "DataCorrectionApiError";
  }
}

async function ensureOk(response: Response, fallback: string): Promise<void> {
  if (response.ok) return;
  const { message } = await readApiFailure(response);
  throw new DataCorrectionApiError(message ?? fallback, response.status);
}

async function getJson<T>(path: string, fallback: string, signal?: AbortSignal): Promise<T> {
  const response = await authenticatedFetch(`${ROUTE}/${path}`, {
    signal,
    headers: { accept: "application/json" },
  });
  await ensureOk(response, fallback);
  return response.json() as Promise<T>;
}

async function post(path: string, body: unknown, fallback: string): Promise<Response> {
  const response = await authenticatedFetch(`${ROUTE}/${path}`, {
    method: "POST",
    headers: {
      accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await ensureOk(response, fallback);
  return response;
}

const withId = (action: string, id: number, extra: Record<string, string> = {}) =>
  `${action}?${new URLSearchParams({ id: String(id), ...extra })}`;

/** All requests, most recently active first. */
export function listCorrectionRequests(signal?: AbortSignal): Promise<CorrectionRequestSummary[]> {
  return getJson("List", "Unable to load data correction requests.", signal);
}

export function getCorrectionRequest(id: number, signal?: AbortSignal): Promise<CorrectionRequestDetail> {
  return getJson(withId("Get", id), "Unable to load the data correction request.", signal);
}

/** When the request last changed; cheap to poll. */
export async function getCorrectionActivityStamp(id: number, signal?: AbortSignal): Promise<string> {
  const stamp = await getJson<{ lastActivityAt: string }>(withId("ActivityStamp", id), "Unable to check for new activity.", signal);
  return stamp.lastActivityAt;
}

/** The user's notifications: own requests with news and, for reviewers, unseen pending requests. Shared by callers. */
export function getCorrectionUpdateSummary(signal?: AbortSignal): Promise<CorrectionUpdateSummary> {
  return sharedRequest(
    "data-correction-update-summary",
    () => getJson<CorrectionUpdateSummary>("UpdateSummary", "Unable to load data correction updates."),
    signal,
  );
}

/** A fingerprint of the whole request list; cheap to poll. */
export function getCorrectionListStamp(signal?: AbortSignal): Promise<CorrectionListStamp> {
  return getJson("ListStamp", "Unable to check for new requests.", signal);
}

/** Opens a request and returns its id. */
export async function createCorrectionRequest(request: NewCorrectionRequest): Promise<number> {
  const response = await post("Create", request, "Unable to create the data correction request.");
  const created = (await response.json()) as { id: number };
  return created.id;
}

/** The configured limits, e.g. the maximum message length for the counter when opening a request. Shared by callers. */
export function getCorrectionSettings(signal?: AbortSignal): Promise<CorrectionSettings> {
  return sharedRequest(
    "data-correction-settings",
    () => getJson<CorrectionSettings>("Settings", "Unable to load the data correction settings."),
    signal,
  );
}

export async function addCorrectionMessage(id: number, text: string): Promise<void> {
  await post(withId("AddMessage", id), { text }, "Unable to post the message.");
}

export async function addCorrectionRevision(id: number, revision: CorrectionRevisionProposal): Promise<void> {
  await post(withId("AddRevision", id), revision, "Unable to propose the revision.");
}

/** Withdraws the user's own request, optionally with a closing message. */
export async function withdrawCorrectionRequest(id: number, text?: string): Promise<void> {
  await post(withId("Withdraw", id), text ? { text } : undefined, "Unable to withdraw the request.");
}

export async function upvoteCorrectionRequest(id: number): Promise<void> {
  await post(withId("Upvote", id), undefined, "Unable to upvote the request.");
}

export async function removeCorrectionUpvote(id: number): Promise<void> {
  await post(withId("RemoveUpvote", id), undefined, "Unable to remove the upvote.");
}

/** Records that the user viewed the request, which clears its update badge. */
export async function markCorrectionRequestSeen(id: number): Promise<void> {
  await post(withId("MarkSeen", id), undefined, "Unable to mark the request as seen.");
}

/** Reviewers only. */
export async function setCorrectionFixCandidate(id: number, revisionNumber: number): Promise<void> {
  await post(withId("SetFixCandidate", id, { revisionNumber: String(revisionNumber) }), undefined, "Unable to flag the fix candidate.");
}

/** Reviewers only. */
export async function clearCorrectionFixCandidate(id: number): Promise<void> {
  await post(withId("ClearFixCandidate", id), undefined, "Unable to clear the fix candidate.");
}

/** Reviewers only. Approves the chosen revision, optionally with a closing message. */
export async function approveCorrectionRequest(id: number, revisionNumber: number, text?: string): Promise<void> {
  await post(withId("Approve", id), { revisionNumber, text: text || null }, "Unable to approve the request.");
}

/** Reviewers only. The reason is required. */
export async function rejectCorrectionRequest(id: number, reason: string): Promise<void> {
  await post(withId("Reject", id), { text: reason }, "Unable to reject the request.");
}
