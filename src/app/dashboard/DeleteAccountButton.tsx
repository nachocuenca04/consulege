"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { dashboard } from "@/lib/copy/dashboard";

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
      <button type="button" onClick={() => setConfirming(true)} style={{ color: "crimson" }}>
        {dashboard.deleteAccount.trigger}
      </button>
    );
  }

  return (
    <div style={{ border: "1px solid crimson", padding: 12, marginTop: 12 }}>
      <p>
        <strong>{dashboard.deleteAccount.confirmWarning}</strong> {dashboard.deleteAccount.confirmPrompt}
      </p>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ display: "flex", gap: 12 }}>
        <button type="button" onClick={handleDelete} disabled={loading} style={{ color: "crimson" }}>
          {loading ? dashboard.deleteAccount.confirming : dashboard.deleteAccount.confirm}
        </button>
        <button type="button" onClick={() => setConfirming(false)} disabled={loading}>
          {dashboard.deleteAccount.cancel}
        </button>
      </div>
    </div>
  );
}
