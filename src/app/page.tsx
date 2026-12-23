import InkCursor from "@/components/InkCursor";
import Opening from "@/components/opening/Opening";
import Projects from "@/components/projects/Projects";

export default function Home() {
  return (
    <main>
      <Opening />
      <Projects />
      <InkCursor />
    </main>
  );
}
