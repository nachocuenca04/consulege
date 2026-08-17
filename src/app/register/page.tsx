import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/supabase/session";
import { RegisterForm } from "./RegisterForm";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";

export default async function RegisterPage() {
  if (await isAuthed()) {
    redirect("/dashboard");
  }

  return (
    <>
      <TopNavBar authed={false} />
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl">
        <RegisterForm />
      </main>
      <Footer />
    </>
  );
}
