"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next");
  // "error" is set when the form was posted without JavaScript and the sign-in failed.
  const [error, setError] = useState(params.get("error") ? "Invalid email or password" : "");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), password: f.get("password"), next }),
    });
    const data = await res.json();
    if (res.ok) window.location.assign(data.redirect);
    else { setError(data.error ?? "Sign in failed"); setBusy(false); }
  }

  return (
    <main className="auth">
      <div>
        <div className="brandline"><span className="logo" aria-hidden="true">S</span>SolvNow XC AI</div>
        <h1>Welcome back</h1>
        <p className="muted sub">Sign in to see survey results and recovery cases.</p>
        {/* method="post": if JavaScript fails to start, credentials are never put in the URL or logs. */}
        <form className="card" method="post" action="/api/auth/login" onSubmit={onSubmit}>
          {next && <input type="hidden" name="next" value={next} />}
          <label htmlFor="email" style={{ marginTop: 0 }}>Email</label>
          <input id="email" name="email" type="email" required autoComplete="username" />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" />
          {error && <p className="err" role="alert">{error}</p>}
          <p style={{ marginBottom: 0 }}><button disabled={busy} style={{ width: "100%" }}>{busy ? "Signing in..." : "Sign in"}</button></p>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
