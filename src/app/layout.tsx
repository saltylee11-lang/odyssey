import { appearanceBoot } from "@/lib/appearance";
import type { Metadata } from "next";
import "./globals.css";
import "./odyssey.css";
import "./cover.css";
import { ToastProvider } from "@/components/ui/Toast";
import { BottomNav } from "@/components/ui/BottomNav";

export const metadata: Metadata = {
  title: "奥德赛 Odyssey · 私人日记",
  description: "写下今天的事，沿时间轴回看自己的生活。",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "奥德赛",
  },
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon-180.png",
  },
};

export const viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

function PWARegister() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
          // Netlify inserts a newline after the charset tag. React expects no text node there.
          const afterCharset = document.head.querySelector('meta[charset]')?.nextSibling;
          if (afterCharset?.nodeType === Node.TEXT_NODE && !afterCharset.textContent.trim()) {
            afterCharset.remove();
          }
          if ('serviceWorker' in navigator) {
            window.addEventListener('load', function() {
              navigator.serviceWorker.register('/sw.js').catch(() => {});
            });
          }
        `,
      }}
    />
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html suppressHydrationWarning lang="zh-CN" className="h-full antialiased">
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <script dangerouslySetInnerHTML={{ __html: appearanceBoot }} />
        <PWARegister />
      </head>
      <body className="min-h-full flex flex-col text-slate-800">
        <BottomNav />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
