import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { sessionOnlyCookie, sessionOptions } from "@/lib/auth/session";

export async function getSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          const temporary = cookieStore.get(sessionOnlyCookie)?.value === "1";
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, sessionOptions(options, temporary)));
        },
      },
    }
  );
}

// React shares this only within the current server render.
export const getReader = cache(async () => {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  return { db, user };
});
