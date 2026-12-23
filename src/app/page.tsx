import Footer from "@/components/Footer";
import InkCursor from "@/components/InkCursor";
import Door from "@/components/gallery/Door";
import Opening from "@/components/opening/Opening";
import Projects from "@/components/projects/Projects";
import { galleryOpen } from "@/data/gallery";

export default function Home() {
  return (
    <main>
      <Projects before={<Opening />} after={galleryOpen && <Door />} />
      <Footer />
      <InkCursor />
    </main>
  );
}
