/**
 * Only allow redirects to paths on this site ("/dashboard"), never to another
 * origin ("https://evil.example", "//evil.example"), so a crafted sign-in link
 * can't send people elsewhere after they sign in.
 */
export function safeRedirect(target: string | string[] | undefined | null, fallback = "/dashboard") {
  const value = Array.isArray(target) ? target[0] : target
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback
  }
  return value
}
