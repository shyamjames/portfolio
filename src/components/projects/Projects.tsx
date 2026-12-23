import type { ReactNode } from "react";
import { profile, projects } from "@/data/portfolio";
import Hold from "./Hold";
import InkEdge from "./InkEdge";
import Intro from "./Intro";
import Scene from "./Scene";
import styles from "./projects.module.css";

type Project = (typeof projects)[number];

function Work({ project, next }: { project: Project; next?: "door" | "footer" }) {
  const dark = project.id === "twinsink";
  return (
    <div className={dark ? styles.dark : styles.light} data-next={next}>
      {dark && <InkEdge kind="rise" />}
      <Scene name={project.id}>
        <h3>{project.title}</h3>
        {project.subtitle && <p className={styles.full}>{project.subtitle}</p>}
        {project.description.map((words) => (
          <p key={words}>{words}</p>
        ))}
        <p className={styles.tech}>{project.tech.join(", ")}</p>
        {project.link && <a href={project.link}>{project.linkText ?? project.title}</a>}
      </Scene>
      {dark && <InkEdge kind="drip" />}
    </div>
  );
}

/** `before` and `after` are the neighbours that stand still together with the first and the last part. */
export default function Projects({ before, after }: { before: ReactNode; after?: ReactNode }) {
  const last = projects[projects.length - 1];
  return (
    <div className={styles.projects}>
      <Hold name="projects">
        {before}
        <section className={styles.dark}>
          <InkEdge kind="rise" />
          <Intro>
            <p className={styles.more}>
              These are some of my projects. There are more on <a href={profile.socials.github}>my GitHub</a>.
            </p>
            <div className={styles.shell}>
              <p className="prompt">
                <span data-typed="">tree projects</span>
              </p>
              <p data-line="">projects</p>
              <ul className={styles.tree}>
                {projects.map((project) => (
                  <li key={project.id} data-line="">
                    <a href={`#${project.id}`}>{project.title}</a>
                    <span className={styles.note}># {project.note}</span>
                  </li>
                ))}
              </ul>
              <p className="prompt" data-line="" aria-hidden="true">
                <i className={styles.caret} />
              </p>
            </div>
          </Intro>
          <InkEdge kind="drip" />
        </section>
      </Hold>

      {projects.slice(0, -1).map((project) => (
        <Work key={project.id} project={project} />
      ))}
      {after ? (
        <Hold name="gallery">
          <Work project={last} next="door" />
          {after}
        </Hold>
      ) : (
        <Work project={last} next="footer" />
      )}
    </div>
  );
}
