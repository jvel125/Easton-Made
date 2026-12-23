import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppChrome } from "@/components/AppChrome";

export const metadata: Metadata = {
  title: "Easton Made",
  description: "Easton Made: a father and son 3D print shop. Made on our street, for yours.",
  applicationName: "Easton Made",
  appleWebApp: { capable: true, title: "Easton Made", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/favicon-48.png", sizes: "48x48", type: "image/png" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F7F5EF" }, { media: "(prefers-color-scheme: dark)", color: "#121413" }], width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Overpass:wght@400;600;700;800;900&display=swap"
        />
      </head>
      <body>
        {children}
        <AppChrome />
      </body>
    </html>
  );
}
