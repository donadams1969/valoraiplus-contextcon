"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ResumeButton({ decisionId }: { decisionId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resume() {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/decisions/${decisionId}/resume`, { method: "POST" });
      const payload = (await response.json()) as { error?: string; skipped?: string[]; decision?: { verdict?: string; status?: string } };
      if (!response.ok) throw new Error(payload.error ?? "Resume failed");
      setMessage(`Resumed: ${payload.decision?.verdict ?? "done"} · skipped ${payload.skipped?.join(", ") || "none"}`);
      router.refresh();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button className="btn btn-primary" onClick={resume} disabled={loading}>
        {loading ? "Loading checkpoint…" : "Resume from Agent 1 checkpoint →"}
      </button>
      {message ? <p className="text-xs mt-2" style={{ color: "var(--emerald)" }}>{message}</p> : null}
      {error ? <p className="text-xs mt-2" style={{ color: "var(--red)" }}>{error}</p> : null}
    </div>
  );
}
