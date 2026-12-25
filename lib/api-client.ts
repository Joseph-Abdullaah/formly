/**
 * Browser-side helper for the app's own /api routes. Every route answers
 * errors as { error: { code, message, details? } }; this turns them into an
 * ApiError so callers can show `message` or react to `code` / `status`.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, string>
  ) {
    super(message)
    this.name = "ApiError"
  }
}

type Json = Record<string, unknown> | unknown[]

export async function api<T = unknown>(
  url: string,
  init: Omit<RequestInit, "body"> & { body?: Json } = {}
): Promise<T> {
  const { body, headers, ...rest } = init
  let res: Response
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, "NETWORK", "You're offline. Check your connection and try again.")
  }

  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: Record<string, string> } } | null)?.error
    throw new ApiError(
      res.status,
      err?.code ?? "UNKNOWN",
      err?.message ?? "Something went wrong. Try again.",
      err?.details
    )
  }
  return data as T
}

/** A short, user-facing message for any thrown error. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Try again.") {
  return error instanceof ApiError ? error.message : fallback
}
