import type { ApiFailure } from "./problemDetails";

export type UpdateFeedback = {
  tone: "info" | "error";
  message: string;
};

export const UPDATE_FEEDBACK_DURATION_MS = 6000;

export const GENERIC_UPDATE_FEEDBACK: UpdateFeedback = {
  tone: "error",
  message: "The update could not be completed. Please try again later.",
};

const UP_TO_DATE_FEEDBACK: UpdateFeedback = {
  tone: "info",
  message: "Already up to date. No newer prices are available yet.",
};

const UNAVAILABLE_FEEDBACK: UpdateFeedback = {
  tone: "error",
  message: "The price data service is currently unreachable. Please try again later.",
};

/** Carries only a user-presentable message; raw server text is never exposed. */
export class UpdateSecurityError extends Error {
  readonly feedback: UpdateFeedback;

  constructor(feedback: UpdateFeedback) {
    super(feedback.message);
    this.name = "UpdateSecurityError";
    this.feedback = feedback;
  }
}

export function classifyUpdateFailure(status: number, failure: ApiFailure): UpdateFeedback {
  if (status === 503) return UNAVAILABLE_FEEDBACK;
  if (status === 400) {
    const noNewHistory = failure.code
      ? failure.code === "no_new_history"
      : failure.legacyPlainText && /returned no price history/i.test(failure.message ?? "");
    if (noNewHistory) return UP_TO_DATE_FEEDBACK;
  }
  return GENERIC_UPDATE_FEEDBACK;
}

export function toUpdateFeedback(cause: unknown): UpdateFeedback {
  return cause instanceof UpdateSecurityError ? cause.feedback : GENERIC_UPDATE_FEEDBACK;
}
