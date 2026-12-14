import type {
  DeviceProfile,
  DisplaySettingChange,
  DisplaySettingsSnapshot,
} from "@/models/DisplaySettings";
import {
  GraphDataSource,
  type GraphSettings,
} from "@/models/GraphSettings";
import { authenticatedFetch } from "./authenticatedFetch";
import { readApiFailure } from "./problemDetails";
import { sharedRequest } from "./sharedRequest";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export class SettingsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "SettingsApiError";
  }
}

function authHeaders(json = false): HeadersInit {
  return {
    accept: "application/json",
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function ensureOk(response: Response, fallback: string): Promise<void> {
  if (response.ok) return;
  const { message } = await readApiFailure(response);
  throw new SettingsApiError(message ?? fallback, response.status);
}

/** Loads the stored settings of the given data sources in one request; sources without stored settings are omitted. */
export function getGraphSettings(
  dataSources: readonly GraphDataSource[],
  signal?: AbortSignal,
): Promise<GraphSettings[]> {
  const sources = [...new Set(dataSources)].sort((a, b) => a - b);
  if (sources.length === 0) return Promise.resolve([]);
  const query = sources.map((source) => `dataSources=${source}`).join("&");
  return sharedRequest(
    `graph-settings:${sources.join(",")}`,
    async () => {
      const response = await authenticatedFetch(`${BASE_URL}/api/Settings/GetGraphSettings?${query}`, {
        headers: authHeaders(),
      });
      await ensureOk(response, "Unable to load graph settings.");
      return response.json() as Promise<GraphSettings[]>;
    },
    signal,
  );
}

export async function updateGraphSetting(
  setting: GraphSettings,
): Promise<void> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Settings/AddOrUpdateGraphSetting`,
    {
      method: "PUT",
      headers: authHeaders(true),
      body: JSON.stringify(setting),
    },
  );
  await ensureOk(response, "Unable to save graph settings.");
}

const deviceProfileValue: Record<DeviceProfile, number> = {
  desktop: 0,
  mobile: 1,
};

export async function getDisplaySettings(
  profile: DeviceProfile,
  expectedSubject?: string,
): Promise<DisplaySettingsSnapshot> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Settings/GetDisplaySettings?deviceProfile=${deviceProfileValue[profile]}`,
    { headers: authHeaders() },
    expectedSubject,
  );
  await ensureOk(response, "Unable to load display settings.");
  return response.json();
}

export async function syncDisplaySettings(
  profile: DeviceProfile,
  changes: DisplaySettingChange[],
  expectedSubject?: string,
): Promise<void> {
  const response = await authenticatedFetch(
    `${BASE_URL}/api/Settings/SyncDisplaySettings`,
    {
      method: "PUT",
      headers: authHeaders(true),
      body: JSON.stringify({
        deviceProfile: deviceProfileValue[profile],
        changes,
      }),
    },
    expectedSubject,
  );
  await ensureOk(response, "Unable to save display settings.");
}
