// The small line icons the website uses (menu, tick, arrow and so on). They are drawn
// with thin lines in the colour of the text around them, and screen readers skip them: the
// button or line they sit in always says in words what it is.
const PATHS = {
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  sidebar: ["M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M9 4v16"],
  chevrons: ["M8 10l4-4 4 4", "M8 14l4 4 4-4"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  arrowUp: ["M12 19V5", "M6 11l6-6 6 6"],
  settings: ["M4 7h8", "M18 7h2", "M4 17h2", "M12 17h8", "M12 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0", "M6 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0"],
  calendar: ["M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M8 3v4", "M16 3v4", "M4 10h16"],
  restart: ["M4 12a8 8 0 1 0 2.4-5.7", "M4 4v5h5"],
  signOut: ["M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4", "M10 16l4-4-4-4", "M14 12H4"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  info: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 11v5.5", "M12 7.5v.5"],
  help: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8", "M12 16.5v.5"],
  compass: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M15.5 8.5l-2 5-5 2 2-5z"],
  globe: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M3 12h18", "M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9", "M12 3c-2.4 2.5-3.6 5.5-3.6 9s1.2 6.5 3.6 9"],
  user: ["M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8z", "M4.5 20a7.5 7.5 0 0 1 15 0"],
  shield: ["M12 3l7 3v5c0 4.5-3 8-7 10c-4-2-7-5.5-7-10V6z"],
  chat: ["M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"],
  bookmark: ["M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"],
  send: ["M21 3L3 10.5l6.5 3 3 6.5z", "M9.5 13.5L21 3"],
  clock: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 7.5V12l3 2"],
  file: ["M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M14 3v5h5", "M9 13h6", "M9 17h4"],
  quote: ["M5 17v-4a5 5 0 0 1 5-5", "M5 13h4v4H5z", "M14 17v-4a5 5 0 0 1 5-5", "M14 13h4v4h-4z"],
  arrowLeft: ["M19 12H5", "M11 6l-6 6 6 6"],
  arrowRight: ["M5 12h14", "M13 6l6 6-6 6"],
  // The two thumbs come from the Lucide icon set (ISC licence).
  thumbUp: [
    "M7 10v12",
    "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z",
  ],
  thumbDown: [
    "M17 14V2",
    "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z",
  ],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {PATHS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
