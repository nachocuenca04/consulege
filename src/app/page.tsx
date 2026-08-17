import Link from "next/link";
import { home } from "@/lib/copy/home";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { Button } from "@/components/ui/Button";
import { isAuthed } from "@/lib/supabase/session";

export default async function Home() {
  const authed = await isAuthed();

  return (
    <>
      <TopNavBar authed={authed} />
      <main className="flex-grow flex flex-col items-center justify-center px-margin-mobile md:px-margin-desktop py-3xl max-w-[48rem] mx-auto w-full text-center">
        <h1 className="font-serif text-headline-lg-mobile md:text-display-lg font-bold text-primary mb-md">
          {home.title}
        </h1>
        <p className="text-body-lg text-on-surface-variant max-w-[36rem] mx-auto mb-xl">{home.description}</p>
        <div className="flex gap-md">
          {authed ? (
            <Link href="/dashboard">
              <Button variant="primary">{home.goToDashboard}</Button>
            </Link>
          ) : (
            <>
              <Link href="/login">
                <Button variant="secondary">{home.login}</Button>
              </Link>
              <Link href="/register">
                <Button variant="primary">{home.register}</Button>
              </Link>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
