import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Gallery from "@/components/gallery/Gallery";
import { isOpen, readPhotos } from "@/data/gallery";

export const metadata: Metadata = {
  title: "Gallery — Shyam James",
  description: "Walk around a sketched gallery and find Shyam James's photos.",
};

export const viewport: Viewport = {
  themeColor: "#060506",
};

export default function GalleryPage() {
  const photos = readPhotos();
  if (!isOpen(photos)) notFound();
  return <Gallery photos={photos} />;
}
