import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AccountPaths from "../components/AccountPaths";
import { useAuth } from "../auth";

export default function Login() {
  const [params] = useSearchParams();
  const manager = params.get("account") === "manager";
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault(); // stop the browser's own form reload
    setError(null);
    setBusy(true);
    try {
      await login(email, password, manager);
      navigate(manager ? "/manager" : "/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h1>{manager ? "Manager sign-in" : "Driver sign-in"}</h1>
      <AccountPaths manager={manager}/>
      {manager && <p>Use the manager account assigned to your parking facility.</p>}
      <form onSubmit={onSubmit}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button type="submit" disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
      </form>
      {error && <div className="error">{error}</div>}
      {!manager && <p>New driver? <Link to="/register">Create a driver account</Link></p>}
    </div>
  );
}