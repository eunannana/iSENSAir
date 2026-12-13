const iconPaths = {
  dashboard: ["M3 3h7v7H3z", "M14 3h7v4h-7z", "M14 11h7v10h-7z", "M3 14h7v7H3z"],
  readings: ["M3 12h4l3-7 4 14 3-7h4"],
  trends: ["M3 4v16h18", "M6 15l5-5 4 3 5-6"],
  records: ["M3 4h18v16H3z M10 9v11", "M3 9h18", "M3 14h18"],
  ai: ["M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"],
  alerts: ["M10 20a2 2 0 0 0 4 0 M18 8a6 6 0 0 0-12 0c0 6-2 7-2 9h16c0-2-2-3-2-9z"],
  reports: ["M6 3h8l4 4v14H6z M14 3v5h4", "M9 12h6", "M9 16h6"],
  settings: ["M4 7h16 M4 12h16 M4 17h16", "M8 5v4", "M16 10v4", "M10 15v4"],
  about: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z", "M12 11v6 M12 7h.01"],
  manual: ["M12 6c-2-2-5-3-9-2v14c4-1 7 0 9 2", "M12 6c2-2 5-3 9-2v14c-4-1-7 0-9 2", "M12 6v14"],
};

export default function NavigationIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      aria-hidden="true"
      data-nav-icon={name}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconPaths[name].map((path) => <path key={path} d={path} pathLength="1" />)}
    </svg>
  );
}
