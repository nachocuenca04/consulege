"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "./Button";

export function TopNavBar({ authed }: { authed: boolean }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="bg-surface sticky top-0 z-50 border-b border-outline-variant">
      <div className="flex justify-between items-center w-full px-margin-mobile md:px-margin-desktop py-md max-w-container-max mx-auto">
        <Link href="/" className="font-serif text-headline-md font-bold text-primary">
          Consulege
        </Link>

        <div className="hidden md:flex items-center gap-md">
          {authed ? (
            <>
              <Link href="/dashboard" className="text-body-md text-on-surface-variant hover:text-primary transition-colors">
                Panel
              </Link>
              <Button variant="secondary" onClick={handleSignOut}>
                Cerrar sesión
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-body-md text-on-surface-variant hover:text-primary transition-colors">
                Iniciar sesión
              </Link>
              <Link href="/register">
                <Button variant="primary">Crear cuenta</Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden text-on-surface"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-outline-variant px-margin-mobile py-md flex flex-col gap-md">
          {authed ? (
            <>
              <Link href="/dashboard" className="text-body-md text-on-surface-variant" onClick={() => setMenuOpen(false)}>
                Panel
              </Link>
              <Button variant="secondary" onClick={handleSignOut}>
                Cerrar sesión
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-body-md text-on-surface-variant" onClick={() => setMenuOpen(false)}>
                Iniciar sesión
              </Link>
              <Link href="/register" onClick={() => setMenuOpen(false)}>
                <Button variant="primary" className="w-full">
                  Crear cuenta
                </Button>
              </Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}
