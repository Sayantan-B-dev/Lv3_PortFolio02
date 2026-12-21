import type { SpaceId } from "./models";
import {
  CERTIFICATIONS,
  FAQ,
  HIRING,
  LANGUAGES,
  LINKS,
  PROFILE,
  PROJECT_TECH_SUMMARY,
  PROJECTS,
  SKILLS,
  STATS,
} from "./portfolio";

export type ThemedRoomId =
  | "architect"
  | "gallery"
  | "core"
  | "journey"
  | "playground"
  | "gateway";

export type RoomId = "home" | ThemedRoomId;

export type RoomPalette = {
  wall: string;
  wallAccent: string;
  floor: string;
  ceiling: string;
  trim: string;
  light: string;
  text: string;
};

export type FrameContent = {
  id: string;
  caption: string;
  tone: string;
  /** Still image or looping clip under `/public`. */
  image?: string;
  /** Opens this link when the frame is clicked. */
  href?: string;
  /** Smaller caption shown under the frame in the room. */
  subcaption?: string;
};

export type NoteLink = {
  label: string;
  href: string;
};

export type NoteContent = {
  id: string;
  label: string;
  message: string;
  links?: readonly NoteLink[];
};

/** A physical door centred on one flat wall of the hexagon. */
export type DoorSpec = {
  id: string;
  label: string;
  /** Radians around the room; 0 is the front wall, PI the back wall. */
  angle: number;
  destination: RoomId;
  /** Leaf and frame accent, one colour per destination. */
  color: string;
  /** Navigation order shown on the leaf plaque. */
  order?: number;
};

export type RoomContent = {
  id: RoomId;
  kind: "home" | "room";
  eyebrow: string;
  title: string;
  intro: string;
  arrivalTitle: string;
  next?: RoomId;
  palette: RoomPalette;
  /** Null keeps the home room sealed from the outside. */
  space: SpaceId | null;
  /** Face angles of the hexagon that carry a window. */
  windows: readonly number[];
  doors: readonly DoorSpec[];
  frames: readonly FrameContent[];
  notes: readonly NoteContent[];
  /** The Playground screen; referenced from config instead of the component. */
  video?: string;
};

/** One shared shell for every room, exactly as requested. */
export const SHELL_PALETTE: RoomPalette = {
  wall: "#e8e5dd",
  wallAccent: "#bdb9b0",
  floor: "#6f6d68",
  ceiling: "#f4f1ea",
  trim: "#9b9890",
  light: "#ffffff",
  text: "#181818",
};

export const START_ROOM: RoomId = "home";

export const THEMED_ROOM_ORDER: readonly ThemedRoomId[] = [
  "architect",
  "gallery",
  "core",
  "journey",
  "playground",
  "gateway",
];

export const ROOM_ORDER: readonly RoomId[] = ["home", ...THEMED_ROOM_ORDER];

/** Face angles of the regular hexagon: one flat wall each. */
export const ROOM_FACE_ANGLES = [
  0,
  Math.PI / 3,
  (Math.PI * 2) / 3,
  Math.PI,
  (Math.PI * 4) / 3,
  (Math.PI * 5) / 3,
] as const;

/** Themed rooms open four windows; face 0 holds the door and PI the content. */
const ROOM_WINDOWS = [
  Math.PI / 3,
  (Math.PI * 2) / 3,
  (Math.PI * 4) / 3,
  (Math.PI * 5) / 3,
] as const;

const ROOM_TITLES: Record<ThemedRoomId, string> = {
  architect: "The Architect",
  gallery: "The Gallery",
  core: "The Core",
  journey: "The Journey",
  playground: "The Playground",
  gateway: "The Gateway",
};

/** One colour per destination, shared by the Home door and the room itself. */
export const DOOR_COLORS: Record<ThemedRoomId, string> = {
  architect: "#8a8a8a",
  gallery: "#a0a0a0",
  core: "#b0b0b0",
  journey: "#c0c0c0",
  playground: "#d0d0d0",
  gateway: "#e0e0e0",
};
/** The gateway portal returns to the island, so it gets the light home colour. */
const HOME_PORTAL_COLOR = "#ffffff";

/** Home has one numbered door on each of its six faces. */
const HOME_DOORS: readonly DoorSpec[] = THEMED_ROOM_ORDER.map(
  (id, index) => ({
    id: `home-${id}`,
    label: ROOM_TITLES[id],
    angle: ROOM_FACE_ANGLES[index],
    destination: id,
    color: DOOR_COLORS[id],
    order: index + 1,
  }),
);

function themedDoor(id: ThemedRoomId): DoorSpec {
  const index = THEMED_ROOM_ORDER.indexOf(id);
  // The gateway closes the loop back on the home island instead of architect.
  const next: RoomId =
    id === "gateway" ? "home" : THEMED_ROOM_ORDER[index + 1];
  return {
    id: `${id}-door`,
    label: next === "home" ? "Home" : ROOM_TITLES[next],
    angle: 0,
    destination: next,
    color: next === "home" ? HOME_PORTAL_COLOR : DOOR_COLORS[next],
  };
}

function projectFrames(): FrameContent[] {
  return [
    {
      id: "gallery-blueeye",
      caption: "BlueEye",
      subcaption: "Artist discovery & booking",
      tone: "#c7d8f0",
      image: "/images/gifs/project1.gif",
      href: PROJECTS[0]?.live,
    },
    {
      id: "gallery-lnkzoo",
      caption: "LnkZoo",
      subcaption: "Community link discovery",
      tone: "#d8c7f0",
      image: "/images/gifs/project2.gif",
      href: PROJECTS[1]?.live,
    },
    {
      id: "gallery-redocs",
      caption: "Re-Docs",
      subcaption: "Knowledge & note management",
      tone: "#f0d8c7",
      image: "/images/gifs/project3.gif",
      href: PROJECTS[2]?.live,
    },
  ];
}

function certificateFrames(): FrameContent[] {
  return CERTIFICATIONS.map((cert, index) => ({
    id: `journey-cert-${index + 1}`,
    caption: cert.name,
    subcaption: "Certification",
    tone: "#e7dcf2",
    image: cert.image,
    href: cert.url,
  }));
}

export const ROOMS: Record<RoomId, RoomContent> = {
  home: {
    id: "home",
    kind: "home",
    eyebrow: "Welcome",
    title: "Sayantan Bharati",
    intro: "Full Stack Developer · MERN · Python",
    arrivalTitle: "Home",
    palette: SHELL_PALETTE,
    space: null,
    windows: [],
    doors: HOME_DOORS,
    frames: [
      {
        id: "home-hero",
        caption: "Sayantan Bharati",
        subcaption: "Full Stack Developer",
        tone: "#e8e4da",
        image: "/images/gifs/home1.gif",
      },
    ],
    notes: [
      {
        id: "home-note",
        label: "The road",
        message: `${PROFILE.tagline} ${PROFILE.hero} Seven paper stops sit along one looping road. Walk on, or use the route map to travel straight to a stop.`,
      },
    ],
  },
  architect: {
    id: "architect",
    kind: "room",
    eyebrow: "Room one",
    title: "The Architect",
    intro: "About, skills, philosophy and the person behind the code.",
    arrivalTitle: "The Architect",
    next: "gallery",
    palette: SHELL_PALETTE,
    space: "space1",
    windows: ROOM_WINDOWS,
    doors: [themedDoor("architect")],
    frames: [
      {
        id: "architect-01",
        caption: "Full stack, end to end",
        subcaption: "About",
        tone: "#d8c4a4",
        image: "/images/gifs/architect1.gif",
      },
      {
        id: "architect-02",
        caption: "Clean architecture first",
        subcaption: "Philosophy",
        tone: "#9fae9d",
        image: "/images/gifs/architect2.gif",
      },
      {
        id: "architect-03",
        caption: "Practical solutions, always",
        subcaption: "Approach",
        tone: "#c5a8a0",
        image: "/images/gifs/architect3.gif",
      },
    ],
    notes: [
      {
        id: "architect-about",
        label: "About me",
        message:
          "I build full-stack MERN applications end-to-end: data models, secure authentication, REST APIs, Redis caching, and pixel-level frontends people enjoy using. Clean architecture first, practical solutions always.",
        links: [
          { label: "GitHub", href: "https://github.com/Sayantan-B-dev" },
          { label: "LinkedIn", href: "https://www.linkedin.com/in/sayantanbharati/" },
        ],
      },
      {
        id: "architect-focus",
        label: "What I focus on",
        message:
          "Scalable REST APIs and clean architecture. Secure session and token auth. Responsive, user-focused product UIs. WebGL and Canvas interactive effects. By the numbers: " +
          STATS.map((stat) => `${stat.value} ${stat.label.toLowerCase()}`).join(", ") +
          ". " +
          PROFILE.quote,
      },
      {
        id: "architect-skills",
        label: "Toolkit",
        message: `Frontend: ${SKILLS.frontend.join(", ")}. Backend: ${SKILLS.backend.join(", ")}. Tools: ${SKILLS.tools.join(", ")}. Languages: ${LANGUAGES.map((language) => `${language.name} (${language.level.toLowerCase()})`).join(", ")}.`,
      },
    ],
  },
  gallery: {
    id: "gallery",
    kind: "room",
    eyebrow: "Room two",
    title: "The Gallery",
    intro: "BlueEye · LnkZoo · Re-Docs. Production work, not tutorials.",
    arrivalTitle: "The Gallery",
    next: "core",
    palette: SHELL_PALETTE,
    space: "space2",
    windows: ROOM_WINDOWS,
    doors: [themedDoor("gallery")],
    frames: projectFrames(),
    notes: PROJECTS.map((project) => ({
      id: `gallery-${project.name.toLowerCase()}`,
      label: project.name,
      message: `${project.tagline}. Tech: ${project.tech.join(", ")}. ${project.features.join(" ")}`,
      links: [
        { label: "Live site", href: project.live },
        { label: "Source", href: project.github },
      ],
    })),
  },
  core: {
    id: "core",
    kind: "room",
    eyebrow: "Room three",
    title: "The Core",
    intro: "MERN, Next.js, Python, databases and WebGL.",
    arrivalTitle: "The Core",
    next: "journey",
    palette: SHELL_PALETTE,
    space: "space3",
    windows: ROOM_WINDOWS,
    doors: [themedDoor("core")],
    frames: [
      {
        id: "core-01",
        caption: "MERN stack",
        subcaption: "MongoDB · Express · React · Node",
        tone: "#c7d8f0",
        image: "/images/gifs/core1.gif",
      },
      {
        id: "core-02",
        caption: "Next.js 16 & TypeScript",
        subcaption: "App Router · RSC · server actions",
        tone: "#d8c7f0",
        image: "/images/gifs/core2.gif",
      },
      {
        id: "core-03",
        caption: "Python & data",
        subcaption: "DSA · automation · databases",
        tone: "#f0d8c7",
        image: "/images/gifs/core3.gif",
      },
    ],
    notes: [
      {
        id: "core-frontend",
        label: "Frontend",
        message: SKILLS.frontend.join(" · "),
      },
      {
        id: "core-backend",
        label: "Backend",
        message: SKILLS.backend.join(" · "),
      },
      {
        id: "core-tools",
        label: "Tools & Ops",
        message: SKILLS.tools.join(" · "),
      },
    ],
  },
  journey: {
    id: "journey",
    kind: "room",
    eyebrow: "Room four",
    title: "The Journey",
    intro: "Work experience, education and certifications.",
    arrivalTitle: "The Journey",
    next: "playground",
    palette: SHELL_PALETTE,
    space: "space4",
    windows: ROOM_WINDOWS,
    doors: [themedDoor("journey")],
    frames: certificateFrames(),
    notes: [
      {
        id: "journey-work",
        label: "Experience",
        message:
          "Freelance music producer and sound engineer (2021–2025): 900+ client projects, workflow optimisation and deadline-driven delivery. Crew member at McDonald's, Kolkata (2020–2021).",
        links: [
          { label: "LinkedIn", href: "https://www.linkedin.com/in/sayantanbharati/" },
        ],
      },
      {
        id: "journey-education",
        label: "Education",
        message:
          "Diploma in Computer Science & Technology, Kingston Educational Institute (2024–2026), OGPA 9.2. B.Tech in Computer Science and Engineering, Brainware University (2025–2029), ongoing.",
      },
      {
        id: "journey-certs",
        label: "Certifications",
        message:
          "Eight completed programmes across full-stack development, Python, JavaScript, DSA and interview preparation. Click any certificate frame to open its verification page.",
        links: CERTIFICATIONS.map((cert) => ({
          label: cert.name,
          href: cert.url,
        })),
      },
    ],
  },
  playground: {
    id: "playground",
    kind: "room",
    eyebrow: "Room five",
    title: "The Playground",
    intro: "Interactive effects, creative coding and experiments.",
    arrivalTitle: "The Playground",
    next: "gateway",
    palette: SHELL_PALETTE,
    space: "space5",
    windows: ROOM_WINDOWS,
    doors: [themedDoor("playground")],
    frames: [
      {
        id: "playground-01",
        caption: "Canvas physics",
        subcaption: "Particles and motion",
        tone: "#e7dcf2",
        image: "/images/gifs/playground1.gif",
      },
      {
        id: "playground-02",
        caption: "WebGL effects",
        subcaption: "Shader-driven visuals",
        tone: "#d5c7e3",
        image: "/images/gifs/playground2.gif",
      },
      {
        id: "playground-03",
        caption: "Experiments",
        subcaption: "Small ideas, tested live",
        tone: "#f0e6d4",
        image: "/images/gifs/playground3.gif",
      },
    ],
    notes: [
      {
        id: "playground-canvas",
        label: "Canvas work",
        message:
          "Small canvas and WebGL experiments: particle fields, pointer-reactive scenes and motion studies. They are built to run at a steady frame rate on ordinary hardware.",
      },
      {
        id: "playground-craft",
        label: "Creative coding",
        message:
          "The playground is where visual ideas get tested: shader sketches, procedural shapes and interactive details that later inform production interfaces.",
      },
      {
        id: "playground-note",
        label: "More soon",
        message:
          "This stop is the sandbox: interactive effects, creative coding and experiments that do not fit anywhere else in the portfolio.",
      },
    ],
  },
  gateway: {
    id: "gateway",
    kind: "room",
    eyebrow: "Room six",
    title: "The Gateway",
    intro: "Contact, GitHub, LinkedIn and hiring information.",
    arrivalTitle: "The Gateway",
    next: "home",
    palette: SHELL_PALETTE,
    space: "space6",
    windows: ROOM_WINDOWS,
    doors: [themedDoor("gateway")],
    frames: [
      {
        id: "gateway-email",
        caption: "Email",
        subcaption: "Sayantan Bharati",
        tone: "#c7e0d8",
        image: "/images/gifs/contact1.gif",
        href: "mailto:sayantanbharati611@gmail.com",
      },
      {
        id: "gateway-github",
        caption: "GitHub",
        subcaption: "@Sayantan-B-dev",
        tone: "#d8d8e0",
        href: "https://github.com/Sayantan-B-dev",
      },
      {
        id: "gateway-linkedin",
        caption: "LinkedIn",
        subcaption: "Sayantan Bharati",
        tone: "#c7d0e0",
        href: "https://www.linkedin.com/in/sayantanbharati/",
      },
      {
        id: "gateway-resume",
        caption: "Résumé",
        subcaption: "Download PDF",
        tone: "#e8d8c0",
        href: LINKS.resume,
      },
    ],
    notes: [
      {
        id: "gateway-contact",
        label: "Get in touch",
        message:
          "Open to freelance projects and full-time Full Stack Developer roles. Based in Kolkata, India, working remotely across time zones. Replies within a day.",
        links: [
          { label: "Email", href: "mailto:sayantanbharati611@gmail.com" },
          { label: "Fiverr", href: "https://www.fiverr.com/sayantan_dev?public_mode=true" },
          { label: "Résumé", href: LINKS.resume },
        ],
      },
      {
        id: "gateway-links",
        label: "Elsewhere",
        message:
          "GitHub for code, LinkedIn for the professional record, Fiverr for freelance work.",
        links: [
          { label: "GitHub", href: "https://github.com/Sayantan-B-dev" },
          { label: "LinkedIn", href: "https://www.linkedin.com/in/sayantanbharati/" },
          { label: "Fiverr", href: "https://www.fiverr.com/sayantan_dev?public_mode=true" },
        ],
      },
      {
        id: "gateway-hiring",
        label: "Hiring",
        message: `${HIRING.map((item) => `${item.label}: ${item.value}`).join(". ")}. Stack: ${PROJECT_TECH_SUMMARY.join(", ")}.`,
        links: [
          { label: "Fiverr", href: LINKS.fiverr },
          { label: "Original site", href: LINKS.site },
        ],
      },
      {
        id: "gateway-faq",
        label: "Questions, answered",
        message: FAQ.map(
          (item) => `${item.question} ${item.answer}`,
        ).join(" "),
        links: [
          { label: "Email", href: `mailto:${PROFILE.email}` },
          { label: "GitHub", href: LINKS.github },
          { label: "LinkedIn", href: LINKS.linkedin },
        ],
      },
    ],
  },
};

export function getRoom(id: RoomId): RoomContent {
  return ROOMS[id];
}

export function getNextRoom(id: RoomId): RoomContent {
  const next = ROOMS[id].next ?? "architect";
  return ROOMS[next];
}

export function getDoorLabel(id: RoomId): string {
  return ROOMS[id].doors[0]?.label ?? "";
}

