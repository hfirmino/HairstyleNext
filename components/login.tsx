"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

export function Login({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.ok) router.refresh();
      else setError((await response.json()).error);
    } catch {
      setError("Sem ligação ao servidor. Tenta de novo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <h1>Simulador de cortes</h1>
      {configured ? (
        <form onSubmit={submit}>
          <label htmlFor="password">Palavra-passe</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
          <button className="primary" disabled={busy}>{busy ? "A entrar…" : "Entrar"}</button>
          <p className="error" role="alert">{error}</p>
        </form>
      ) : (
        <p>Falta definir APP_PASSWORD no servidor, com pelo menos 12 caracteres.</p>
      )}
    </main>
  );
}
