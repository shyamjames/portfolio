import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ display: "grid", alignContent: "center", justifyItems: "start", gap: "1.25rem", minHeight: "100svh", padding: "var(--edge)" }}>
      <p className="prompt">cd this-page</p>
      <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "clamp(2.75rem, 7vw, 6rem)", lineHeight: 0.95 }}>
        No such file or directory
      </h1>
      <Link href="/" style={{ fontSize: "1.25rem", fontWeight: 700, textDecoration: "underline", textUnderlineOffset: "0.25em" }}>
        Go back home
      </Link>
    </main>
  );
}
