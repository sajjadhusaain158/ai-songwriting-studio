export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/lyrics", label: "Lyric Generator" },
  { href: "/music", label: "Music Prompt Generator" },
  { href: "/history", label: "History" },
  { href: "/settings", label: "Settings" },
] as const;

export type NavHref = (typeof NAV_ITEMS)[number]["href"];
