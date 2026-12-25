import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title:"QuoteLoop",
  description:"Keep track of quotes, follow-ups and customer decisions.",
};

export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}<Analytics/></body></html>;
}
