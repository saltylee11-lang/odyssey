import { sessionOnlyCookie, sessionOptions } from "@/lib/auth/session";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const protectedPaths = ["/dashboard", "/journal", "/timeline", "/settings", "/search", "/celebrations", "/api/journal"];

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtected = protectedPaths.some((p) => pathname === p || pathname.startsWith(p + "/"));

  // Skip auth check for non-protected routes entirely
  if (!isProtected) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          const temporary = request.cookies.get(sessionOnlyCookie)?.value === "1";
          for (const {name,value} of cookiesToSet) request.cookies.set(name,value);
          supabaseResponse = NextResponse.next({ request });
          for (const [name, value] of Object.entries(headers)) supabaseResponse.headers.set(name, value);
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, sessionOptions(options, temporary))
          );
        },
      },
    }
  );

  // Use getSession (reads cookie, fast) instead of getUser (network call, slow)
  const { data: { session } } = await supabase.auth.getSession();

  if (!session) {
    if (pathname.startsWith("/api/")) return NextResponse.json({error:"请重新登录。"}, {status:401});
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    for (const cookie of supabaseResponse.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/dashboard/:path*", "/journal/:path*", "/timeline/:path*", "/settings/:path*", "/search/:path*", "/celebrations/:path*", "/api/journal/:path*"],
};
