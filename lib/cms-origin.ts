function firstHeaderValue(value: string | null): string | null {
  return value?.split(",")[0]?.trim() || null;
}

export function isCmsSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return false;

  try {
    const origin = new URL(originHeader);
    if (origin.origin !== originHeader) return false;

    const requestUrl = new URL(request.url);
    const forwardedHost = firstHeaderValue(request.headers.get("x-forwarded-host"));
    const host = forwardedHost || request.headers.get("host") || requestUrl.host;
    const forwardedProtocol = firstHeaderValue(request.headers.get("x-forwarded-proto"));
    const protocol = (forwardedProtocol || requestUrl.protocol).replace(/:?$/, ":").toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") return false;

    return new URL(`${protocol}//${host}`).origin === origin.origin;
  } catch {
    return false;
  }
}
