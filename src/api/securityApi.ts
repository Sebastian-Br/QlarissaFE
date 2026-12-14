import type { Security } from "@/models/Security";
import type { SecurityGraphSettings } from "@/models/GraphSettings";
import { authenticatedFetch } from "./authenticatedFetch";
import { readApiFailure } from "./problemDetails";
import { sharedRequest } from "./sharedRequest";
import { UpdateSecurityError, classifyUpdateFailure } from "./updateFeedback";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export function getSecurity(
  id: number,
  settings: SecurityGraphSettings,
  signal?: AbortSignal,
  fresh = false,
): Promise<Security> {
  const query = new URLSearchParams({
    id: String(id),
    asTotalReturn: String(settings.asTotalReturn),
    totalReturnBaseValue: String(settings.totalReturnBaseValue),
  });
  if (settings.bounds) {
    for (const [key, value] of Object.entries(settings.bounds)) {
      if (value !== null && value !== undefined) query.set(key, String(value));
    }
  }  const url = `${BASE_URL}/api/Security/Get?${query}`;
  const request = async () => {
    const response = await authenticatedFetch(url, {
      headers: { accept: "application/json" },
      signal: fresh ? signal : undefined,
    });

    if (!response.ok) throw new Error("Unable to load security.");

    return response.json() as Promise<Security>;
  };
  return fresh ? request() : sharedRequest(`security:${query}`, request, signal);
}

export async function updateSecurity(id: number): Promise<void> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Security/Update?id=${encodeURIComponent(id)}`,
    {
      method: "POST",
      headers: {},
    },
  );

  if (response.status === 200) return;

  const failure = await readApiFailure(response);
  throw new UpdateSecurityError(classifyUpdateFailure(response.status, failure));
}
