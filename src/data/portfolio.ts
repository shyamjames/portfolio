export const profile = {
  name: "Shyam James",
  jobs: [
    { title: "Jr Software Developer Intern", place: "Software Division, Rajagiri College of Social Sciences" },
    { title: "Full Stack Developer", place: "RLabz" },
  ],
  tagline:
    "I build software that fixes an actual daily annoyance for actual people — like a platform a university now uses to evaluate exam scripts. I care less about the stack and more about whether the thing works when someone depends on it.",
  email: "shyamjames.dev@gmail.com",
  location: "Kochi, Kerala, India",
  socials: {
    github: "https://github.com/shyamjames",
    linkedin: "https://linkedin.com/in/shyamjames74",
    resume: "", // add the PDF to public/ and put its path here; the button stays hidden until then
  },
};

export const about = {
  bio: "I build software that fixes an actual daily annoyance for actual people — like an answer-script evaluation platform for a university. I care less about the stack and more about whether the thing works reliably when someone depends on it.",
  highlights: [
    "Google Student Ambassador (Gemini), May to September 2026 — ran campus events and content, including a Career Glow Up meetup for placement prep.",
    "Placement Cell Representative since 2026.",
    "MCA student, and UGC NET qualified for Assistant Professor — teaching stayed on the table alongside building.",
    "Outside the keyboard: photography, digital painting, and piano.",
  ],
};

export const skills = [
  {
    category: "Backend",
    items: [
      "Django · Django REST Framework",
      "PostgreSQL",
      "Docker",
    ],
  },
  {
    category: "Elsewhere & Systems",
    items: [
      "Java",
      "Rust · Kotlin",
      "Linux systems (daily driver: Arch)",
      "Python tooling & automation",
    ],
  },
  {
    category: "Frontend & Mobile",
    items: [
      "React",
      "Flutter",
      "Android · .NET",
      "Tailwind CSS",
      "TypeScript",
    ],
  },
];

export interface Project {
  id: "raise" | "setherd" | "twinsink";
  title: string;
  subtitle?: string;
  description: string;
  tech: string[];
  link?: string;
  linkText?: string;
}

// Keep the RAISE text to what it is and who uses it.
export const projects: Project[] = [
  {
    id: "raise",
    title: "RAISE",
    subtitle: "Rajagiri Assessment and Intelligent Scoring Engine",
    description:
      "Exam answer scripts, evaluated on a computer instead of on paper. I built about half of it, and the college uses it today.",
    tech: ["Django", "PostgreSQL"],
    link: "https://raise.rajagiri.edu/about/",
    linkText: "About RAISE",
  },
  {
    id: "twinsink",
    title: "TwinSink",
    description:
      "Plays your computer's sound on two devices at once, like speakers and Bluetooth headphones, and delays one so both stay in step. It runs quietly in the background on Linux, no window needed.",
    tech: ["Rust", "PipeWire"],
    link: "https://github.com/shyamjames/twinsink",
    linkText: "See TwinSink on GitHub",
  },
  {
    id: "setherd",
    title: "setherd",
    description:
      "Starts everything a project needs to run, like a web server, a frontend and a worker, as one group. Close it and nothing is left running. On Linux, from the command line, a terminal screen or its own window.",
    tech: ["Rust"],
  },
];

export interface Experience {
  role: string;
  company: string;
  period: string;
  description?: string;
}

export const experience: Experience[] = [
  {
    role: "Jr Software Developer Intern",
    company: "Software Division, Rajagiri College of Social Sciences",
    period: "December 2026 — Present",
    description: "Working on the college's internal projects.",
  },
  {
    role: "Full Stack Developer",
    company: "RLabz",
    period: "December 2025 — Present",
    description:
      "Co-developed RAISE and its desktop companion, RAISE Studio. Helped build, deploy and maintain the website for the 11th International Conference on Social Work in Health and Mental Health.",
  },
  {
    role: "Google Student Ambassador (Gemini)",
    company: "Google",
    period: "May 2026 — September 2026",
    description:
      "Ran campus events and content, including a Career Glow Up meetup for placement prep.",
  },
  {
    role: "Placement Cell Representative",
    company: "Rajagiri College of Social Sciences",
    period: "2026 — Present",
  },
  {
    role: "UGC NET Qualified for Assistant Professor",
    company: "National Testing Agency / UGC",
    period: "Qualified",
    description:
      "Qualified for Assistant Professor in Computer Science and Applications — teaching stayed on the table alongside building.",
  },
];
