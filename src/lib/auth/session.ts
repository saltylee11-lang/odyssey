import type { CookieOptions } from "@supabase/ssr";

// This marker lives as long as the browser session. Its absence preserves
// existing users' Supabase sessions, including ones created before the preference.
export const sessionOnlyCookie = "odyssey-session-only";

export function sessionOptions(options: CookieOptions, temporary: boolean): CookieOptions {
  if (!temporary || (options.maxAge != null && options.maxAge <= 0) || (options.expires && options.expires.getTime() <= Date.now())) {
    return options;
  }
  // Supabase supplies a new maxAge on every auth write, including token refresh.
  // Omit both persistence attributes without mutating shared chunk options.
  const session = { ...options };
  delete session.maxAge;
  delete session.expires;
  return session;
}
