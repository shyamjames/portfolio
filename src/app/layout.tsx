import type { Metadata, Viewport } from "next";
import { Alegreya_Sans, Anek_Latin, Modak } from "next/font/google";
import "./globals.css";

const display = Modak({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const text = Anek_Latin({ subsets: ["latin"], variable: "--font-text" });
// Anek Latin has no italic of its own.
const italic = Alegreya_Sans({ weight: "500", style: "italic", subsets: ["latin"], variable: "--font-italic" });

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
    <html lang="en" className={`${display.variable} ${text.variable} ${italic.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
