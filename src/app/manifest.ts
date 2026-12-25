import type { MetadataRoute } from "next";
import { profile } from "@/data/portfolio";

/** The name and icons a phone uses when somebody adds the site to the home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: profile.name,
    short_name: "Shyam",
    start_url: "/",
    display: "browser",
    background_color: "#f1efed",
    theme_color: "#f1efed",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
