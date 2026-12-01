import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { BrandMark } from "../components/brand-mark";
import { dataSource, isDemoMode } from "../lib/data-source";

export function meta() {
  return [{ title: "Sign in · TrainMesh" }];
}

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try { await dataSource.login(email, password); navigate("/", { replace: true }); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Sign in failed."); }
    finally { setBusy(false); }
  }

  return (
    <main className="login-page">
      <form className="surface-card login-card" onSubmit={submit}>
        <BrandMark large />
        <p className="eyebrow">TRAINMESH</p><h1>Welcome back.</h1><p>Sign in to your private training workspace.</p>
        {isDemoMode && <div className="demo-callout"><span>Demo mode is active. Any credentials open the sample workspace.</span></div>}
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" minLength={isDemoMode ? 1 : 8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button--primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}

