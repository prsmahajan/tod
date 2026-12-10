const origin = "https://local.invalid";

export function safeAuthRedirect(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\s\u0000-\u001f]/.test(value)) return null;

  const url = new URL(value, origin);
  if (url.origin !== origin || url.pathname.startsWith("//")) return null;
  return url.pathname + url.search + url.hash;
}

export function loginUrl(redirect: string, error?: string) {
  const query = new URLSearchParams({ redirect });
  if (error) query.set("error", error);
  return "/login?" + query.toString();
}
