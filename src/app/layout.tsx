import type { Metadata } from "next";
import { EB_Garamond, Open_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { site } from "@/content/site";
import { ThemeProvider } from "@/contexts/theme-context";
import { appearanceBootstrap } from "@/lib/appearance-bootstrap";
import { SignatureIntro } from "@/components/signature-intro";
import { SiteHeader } from "@/components/site-header";
import { Footer } from "@/ui/footer";
import { Intro } from "@/ui/intro";
import "@/styles/globals.css";
// Route styles load with the shell so prefetching a route never preloads a
// stylesheet the current page doesn't use (Chrome warns about those).
import "@/styles/photography.css";
import "@/app/home.module.css";
import "@/components/home/home-banner.module.css";
import "@/components/works/work-row.module.css";

const garamond = EB_Garamond({
  weight: "variable",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  preload: true,
  variable: "--font-eb-garamond",
});

const openSans = Open_Sans({
  weight: "variable",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  preload: true,
  variable: "--font-open-sans",
});

const ogImage = {
  url: "/og-card.jpg",
  width: 1200,
  height: 630,
  alt: `${site.name}'s homepage with a Garamond signature and ${site.hero.asciiLabel.replace(/^C/, "c")}`,
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NODE_ENV === "production" ? site.url : "http://localhost:3000",
  ),
  title: site.title,
  description: site.description,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    url: site.url,
    siteName: site.name,
    title: site.title,
    description: site.description,
    images: [ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
    images: [ogImage],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={openSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceBootstrap }} />
      </head>
      <body className={`${garamond.variable} antialiased`}>
        <ThemeProvider>
          <a className="skip-link" href="#main-content">
            Skip to content
          </a>
          <div className="site-shell">
            <SignatureIntro />
            <SiteHeader>
              <Intro />
            </SiteHeader>
            <main id="main-content" className="site-main" tabIndex={-1}>
              {children}
            </main>
            <Footer />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
