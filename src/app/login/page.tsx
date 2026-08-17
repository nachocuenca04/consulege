"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { auth } from "@/lib/copy/auth";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <>
      <TopNavBar authed={false} />
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl">
        <Card className="w-full max-w-[28rem] p-xl">
          <h1 className="font-serif text-headline-lg font-semibold text-primary mb-lg">{auth.login.heading}</h1>
          <form onSubmit={handleSubmit} className="flex flex-col gap-md">
            <Input
              label={auth.login.emailLabel}
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label={auth.login.passwordLabel}
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && <p className="text-body-sm text-error">{error}</p>}
            <Button type="submit" disabled={loading} className="mt-sm">
              {loading ? auth.login.submitting : auth.login.submit}
            </Button>
          </form>
        </Card>
      </main>
      <Footer />
    </>
  );
}
