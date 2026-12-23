import Link from "next/link";

/** Phone tab bar. Shown on small screens only (see globals.css). */
export function TabBar({ active }: { active: "progress" | "add" | "lists" }) {
  return (
    <nav className="tabbar" aria-label="App">
      <Link href="/" className={active === "progress" ? "on" : ""}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V10M10 19V5M16 19v-6M22 19H2" /></svg>
        Progress
      </Link>
      <Link href="/admin?t=sale#add" className={active === "add" ? "on add" : "add"}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        Add
      </Link>
      <Link href="/admin#lists" className={active === "lists" ? "on" : ""}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
        Manage
      </Link>
    </nav>
  );
}
