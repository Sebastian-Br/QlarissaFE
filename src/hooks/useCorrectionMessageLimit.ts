"use client";

import { useEffect, useState } from "react";
import { getCorrectionSettings } from "@/api/dataCorrectionApi";

/** The server's default, used until the configured value has loaded (the server checks the length anyway). */
const DEFAULT_MAX_MESSAGE_LENGTH = 1000;

/** The configured maximum message length for opening a request, before any request details are available. */
export function useCorrectionMessageLimit(): number {
  const [maxMessageLength, setMaxMessageLength] = useState(DEFAULT_MAX_MESSAGE_LENGTH);

  useEffect(() => {
    const controller = new AbortController();
    getCorrectionSettings(controller.signal)
      .then((settings) => setMaxMessageLength(settings.maxMessageLength))
      .catch(() => {
        // Keep the default; a too long message is still rejected by the server with a clear error.
      });
    return () => controller.abort();
  }, []);

  return maxMessageLength;
}
