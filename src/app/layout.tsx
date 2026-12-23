import type { Metadata, Viewport } from "next";
import { Anek_Latin, Modak } from "next/font/google";
import "./globals.css";

const display = Modak({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const text = Anek_Latin({ subsets: ["latin"], variable: "--font-text" });

export const metadata: Metadata = {
  title: "Shyam James — Software Developer & Builder",
  description:
    "Portfolio of Shyam James, Jr Software Developer Intern and MCA student at Rajagiri College of Social Sciences, Kochi.",
};

export const viewport: Viewport = {
  themeColor: "#F1EFED",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
