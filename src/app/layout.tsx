import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

const GA_MEASUREMENT_ID = "G-LGPZFW0S3G";

const TITLE = "Creos Labs — Marketing technology, built by marketers";
const DESCRIPTION =
  "Outlier tracks competitive content, Signal analyses ad creative before you spend. Both live now.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.creos-labs.com"),
  title: TITLE,
  description: DESCRIPTION,
  // No canonical address and no `og:url` here: they are per page (see src/lib/site-meta.ts). Pages that do not set their own
  // (the signed-in app, dialogs) are not for search engines anyway.
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Creos Labs",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
        {/* Google Analytics sends the page address, and a public share link's address carries its secret token,
            so nothing is loaded or sent on share pages. */}
        <Script id="ga4-init" strategy="afterInteractive">
          {`
            if (location.pathname.indexOf('/share/') === -1) {
              var s = document.createElement('script');
              s.async = true;
              s.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}';
              document.head.appendChild(s);
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}');
            }
          `}
        </Script>
      </body>
    </html>
  );
}
