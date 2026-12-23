import { profile, projects } from "@/data/portfolio";
import InkEdge from "./InkEdge";
import Intro from "./Intro";
import Scene from "./Scene";
import styles from "./projects.module.css";

export default function Projects() {
  return (
    <section id="projects" className={styles.projects}>
      <div className={styles.dark}>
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
      </div>

      {projects.map((project) => {
        const dark = project.id === "twinsink";
        return (
          <div key={project.id} className={dark ? styles.dark : styles.light}>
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
      })}
    </section>
  );
}
