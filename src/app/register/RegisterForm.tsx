"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { auth } from "@/lib/copy/auth";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export function RegisterForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre } },
    });

    setLoading(false);
    if (signUpError) {
      setError(signUpError.message);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <Card className="w-full max-w-[28rem] p-xl">
      <h1 className="font-serif text-headline-lg font-semibold text-primary mb-lg">{auth.register.heading}</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-md">
        <Input label={auth.register.nombreLabel} name="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        <Input
          label={auth.register.emailLabel}
          type="email"
          name="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label={auth.register.passwordLabel}
          type="password"
          name="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
        />
        {error && <p className="text-body-sm text-error">{error}</p>}
        <Button type="submit" disabled={loading} className="mt-sm">
          {loading ? auth.register.submitting : auth.register.submit}
        </Button>
      </form>
    </Card>
  );
}
