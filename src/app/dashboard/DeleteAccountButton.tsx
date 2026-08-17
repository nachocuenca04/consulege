"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { dashboard } from "@/lib/copy/dashboard";
import { Button } from "@/components/ui/Button";

export function DeleteAccountButton() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/perfil", { method: "DELETE" });
      if (!res.ok) throw new Error();
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      setError(dashboard.deleteAccount.error);
      setLoading(false);
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="text-label-md text-error hover:underline"
      >
        {dashboard.deleteAccount.trigger}
      </button>
    );
  }

  return (
    <div className="border border-error rounded-lg p-md">
      <p className="text-body-sm text-on-surface-variant mb-md">
        <strong className="text-on-surface">{dashboard.deleteAccount.confirmWarning}</strong>{" "}
        {dashboard.deleteAccount.confirmPrompt}
      </p>
      {error && <p className="text-body-sm text-error mb-md">{error}</p>}
      <div className="flex gap-md">
        <Button variant="danger" onClick={handleDelete} disabled={loading}>
          {loading ? dashboard.deleteAccount.confirming : dashboard.deleteAccount.confirm}
        </Button>
        <Button variant="secondary" onClick={() => setConfirming(false)} disabled={loading}>
          {dashboard.deleteAccount.cancel}
        </Button>
      </div>
    </div>
  );
}
