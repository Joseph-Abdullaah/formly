import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"

export function sendError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, string>
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details && { details }),
      },
    },
    { status }
  )
}

export async function getUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user || null
}
