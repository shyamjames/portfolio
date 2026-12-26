import Footer from "@/components/Footer";
import InkCursor from "@/components/InkCursor";
import Door from "@/components/gallery/Door";
import Opening from "@/components/opening/Opening";
import Projects from "@/components/projects/Projects";
import { firstRoom } from "@/components/gallery/room";
import { isOpen, readPhotos } from "@/data/gallery";

export default function Home() {
  const photos = readPhotos();
  const open = isOpen(photos);
  return (
    <main>
      <Projects before={<Opening gallery={open} />} after={open && <Door photos={firstRoom(photos.bw).map(({ src }) => src)} />} />
      <Footer />
      <InkCursor />
    </main>
  );
}
