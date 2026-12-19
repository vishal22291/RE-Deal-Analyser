import type { Metadata } from "next";
import "@fontsource-variable/archivo";
import "./globals.css";

export const metadata: Metadata = { title: "Deal analyser", description: "Real estate underwriting against a dividend yield hurdle" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
