import Link from "next/link";

export function Nav() {
  return (
    <nav style={{ display: "flex", gap: "1rem", marginBottom: "1.5rem" }}>
      <Link href="/">Home</Link>
      <Link href="/entries">Entries</Link>
      <Link href="/drafts">Drafts</Link>
      <Link href="/digest">Digest</Link>
      <Link href="/sources">Sources</Link>
      <Link href="/aliases">Aliases</Link>
      <Link href="/settings">Settings</Link>
    </nav>
  );
}
