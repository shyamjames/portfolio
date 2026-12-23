import InkEdge from "@/components/projects/InkEdge";
import { profile } from "@/data/portfolio";
import styles from "./footer.module.css";

const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <InkEdge kind="rise" />
      <div className={styles.contact}>
        <p className="prompt">cat contact.txt</p>
        <address>
          <a href={`mailto:${profile.email}`}>{profile.email}</a>
          <a href={profile.socials.github}>{bare(profile.socials.github)}</a>
          <a href={profile.socials.linkedin}>{bare(profile.socials.linkedin)}</a>
          <span>{profile.location}</span>
        </address>
      </div>
      <a href="#top" className={styles.up}>
        Back to top <kbd aria-hidden="true">cd ~</kbd>
      </a>
    </footer>
  );
}
