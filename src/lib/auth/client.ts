import { createBrowserClient, parseCookieHeader, serializeCookieHeader, type CookieMethodsBrowser } from "@supabase/ssr";
import { sessionOnlyCookie, sessionOptions } from "./session";

function readCookies() {
  return parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? "" }));
}

function sessionOnly() {
  return readCookies().some(cookie => cookie.name === sessionOnlyCookie && cookie.value === "1");
}

function setSessionOnly(temporary: boolean) {
  document.cookie = serializeCookieHeader(sessionOnlyCookie, temporary ? "1" : "", {
    path: "/", sameSite: "lax", secure: location.protocol === "https:",
    ...(temporary ? {} : { maxAge: 0 }),
  });
}

// Keep the choice local to the submitting tab until the SDK actually writes
// the new session. Failed and abandoned requests must not alter other tabs.
let pendingLogin: { temporary: boolean } | undefined;

const browserCookies: CookieMethodsBrowser = {
  getAll: readCookies,
  setAll(writes) {
    if (pendingLogin && writes.some(({ value }) => !!value)) {
      setSessionOnly(pendingLogin.temporary);
      if (sessionOnly() !== pendingLogin.temporary) {
        throw new Error("浏览器无法保存登录设置，请检查 Cookie 权限。");
      }
    }
    const temporary = sessionOnly();
    for (const { name, value, options } of writes) {
      document.cookie = serializeCookieHeader(name, value, sessionOptions(options, temporary));
    }
  },
};

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: typeof document === "undefined" ? undefined : browserCookies }
  );
}

export async function signIn(email: string, password: string, remember: boolean) {
  if (pendingLogin) throw new Error("正在登录，请稍候。");
  if (!navigator.cookieEnabled) throw new Error("请先允许浏览器保存 Cookie，再登录。");
  pendingLogin = { temporary: !remember };
  try {
    return await createClient().auth.signInWithPassword({ email, password });
  } finally {
    pendingLogin = undefined;
  }
}
