import Link from "next/link";
import { home } from "@/lib/copy/home";

export default function Home() {
  return (
    <main style={{ maxWidth: 500, margin: "6rem auto", fontFamily: "sans-serif", textAlign: "center" }}>
      <h1>{home.title}</h1>
      <p>{home.description}</p>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 24 }}>
        <Link href="/login">{home.login}</Link>
        <Link href="/register">{home.register}</Link>
      </div>
    </main>
  );
}
