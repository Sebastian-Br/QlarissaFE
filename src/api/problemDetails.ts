export type ApiFailure = {
  message?: string;
  code?: string;
  legacyPlainText?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function messagesFromArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => nonEmptyString(item) ?? []);
}

function decodeJson(body: string): ApiFailure {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch (error) {
    if (error instanceof SyntaxError) return {};
    throw error;
  }

  if (Array.isArray(value)) {
    return { message: messagesFromArray(value).join("\n") || undefined };
  }
  if (!isRecord(value)) return {};

  const detail = nonEmptyString(value.detail);
  const validation = isRecord(value.errors) ? Object.values(value.errors).flatMap(messagesFromArray) : [];
  const messages = detail ? [detail, ...validation] : validation;
  return {
    message: [...new Set(messages)].join("\n") || nonEmptyString(value.title),
    code: nonEmptyString(value.code),
  };
}

export async function readApiFailure(response: Response): Promise<ApiFailure> {
  const contentType = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  const isJson = contentType?.endsWith("/json") || contentType?.endsWith("+json");
  if (contentType && contentType !== "text/plain" && !isJson) return {};

  // A missing or unreadable body must not hide the HTTP status from callers.
  const body = (await response.text().catch((error: unknown) => {
    if (error instanceof TypeError || (error instanceof DOMException && error.name === "AbortError")) return "";
    throw error;
  })).trim();
  if (!body || body.startsWith("<")) return {};

  if (isJson || /^[{["]/.test(body)) return decodeJson(body);
  return { message: body, legacyPlainText: true };
}
