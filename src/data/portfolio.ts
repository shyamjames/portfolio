export const profile = {
  name: "Shyam James",
  jobs: [
    { title: "Jr Software Developer Intern", place: "Rajagiri College of Social Sciences", since: "Dec 2026" },
    { title: "Full Stack Developer", place: "RLabz", since: "Dec 2025" },
  ],
  /** Beside the name on wide screens. */
  intro: [
    "I'm an MCA student who builds software, for work and for fun.",
    "At work it's web apps like RAISE, which my college uses. For myself it's small Linux tools in Rust.",
    "I also take photos.",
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
  /** A few words after its name in the terminal. */
  note: string;
  subtitle?: string;
  /** One paragraph each. */
  description: string[];
  tech: string[];
  link?: string;
  linkText?: string;
}

// Keep the RAISE text to what its public page says. How it works inside is confidential.
export const projects: Project[] = [
  {
    id: "raise",
    title: "RAISE",
    note: "exams at my college, end to end",
    subtitle: "Rajagiri Assessment and Intelligent Scoring Engine",
    description: [
      "The platform for exams at my college, from administration and digital valuation to results, reports and audit. It's in use today.",
      "I'm one of its two developers. I took part in the whole life cycle: system design, database, interface, code, testing and launch.",
    ],
    tech: ["Django", "PostgreSQL"],
    link: "https://raise.rajagiri.edu/about/",
    linkText: "About RAISE",
  },
  {
    id: "twinsink",
    title: "TwinSink",
    note: "one sound, two devices",
    description: [
      "Plays your computer's sound on two devices at once, like speakers and Bluetooth headphones, and delays one so both stay in step.",
      "Each device has its own volume, mute and delay. Both can play the same sound, or one takes the left side and the other the right. If a headset drops out, it reconnects by itself. Runs in the background on Linux, with a command line, a terminal screen and a window to control it.",
    ],
    tech: ["Rust", "PipeWire"],
    link: "https://github.com/shyamjames/twinsink",
    linkText: "See TwinSink on GitHub",
  },
  {
    id: "setherd",
    title: "setherd",
    note: "a project's servers, as one group",
    description: [
      "Starts everything a project needs to run, like a web server, a frontend and a worker, as one group. Close it and nothing is left running.",
      "Start, stop or restart each process on its own, or pick several and handle them as a batch when a project has a lot to run. On Linux, from the command line, a terminal screen or its own window.",
    ],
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
