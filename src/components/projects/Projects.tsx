import { projects } from "@/data/portfolio";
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
          <p className="prompt">ls projects</p>
          <ul className={styles.list}>
            {projects.map((project) => (
              <li key={project.id}>
                <a href={`#${project.id}`}>{project.title}</a>
              </li>
            ))}
          </ul>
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
              <p>{project.description}</p>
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
