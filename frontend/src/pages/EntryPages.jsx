import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import api from "../api/client";
import Navbar, { WorkspaceTopbar } from "../components/Navbar";
import "./EntryPages.css";
import { GoogleLogin } from "@react-oauth/google";

const authOptions = {withCredentials:true};
const cleared = "sales-workspace-signed-out";
const brand = <><span className="entry-mark" aria-hidden="true">↗</span> Sales Forecasting</>;

function EntryHeader({signIn=false}) {
  return <header className="entry-header"><Link className="entry-brand" to="/">{brand}</Link>{signIn
    ? <Link className="entry-secondary" to="/">Back to home</Link>
    : <Link className="entry-secondary" to="/login">Sign in</Link>}</header>;
}

export function Home() {
  return <div className="entry-page">
    <EntryHeader/>
    <main className="entry-wrap">
      <section className="entry-hero">
        <div><span className="entry-kicker">SALES INTELLIGENCE</span><h1>See your pipeline.<br/>Plan what’s next.</h1><p>Track leads, explore forecasts, and turn sales history into decisions in one workspace.</p><Link className="entry-primary" to="/login">Get started <span aria-hidden="true">→</span></Link></div>
        <div className="entry-preview" aria-label="Illustrative workspace preview">
          <span className="entry-kicker">SAMPLE WORKSPACE</span><h2>Sales outlook</h2>
          <div className="entry-preview-row"><div><span>Sample leads</span><strong>30</strong></div><div><span>Projected units</span><strong>340</strong></div></div>
          <svg viewBox="0 0 340 100" aria-hidden="true"><path d="M4 79 L58 67 L114 71 L169 47" fill="none" stroke="#7186AE" strokeWidth="4" strokeLinecap="round"/><path d="M169 47 L224 37 L279 25 L336 11" fill="none" stroke="#2356FF" strokeWidth="4" strokeDasharray="7 6" strokeLinecap="round"/></svg>
          <small>Illustrative data · not a live forecast</small>
        </div>
      </section>
      <div className="entry-features">
        <article><h2>Dashboard</h2><p>Explore leads by company and status.</p></article>
        <article><h2>Sales Prediction</h2><p>Preview a CSV and project monthly sales units.</p></article>
        <article><h2>Strategic Info</h2><p>See what to check before acting on the outlook.</p></article>
      </div>
    </main>
  </div>;
}

export function Login() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const next = location.state?.from;
  const destination = typeof next==="string" && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/Dashboard/";
  async function signIn(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      await api.post("/auth/login",{email:String(data.get("email")).trim(),password:data.get("password")},authOptions);
      navigate(destination,{replace:true});
    } catch (err) {
      const status = err?.response?.status;
      setError(status===401?"Email or password is incorrect.":status===503?"Demo sign-in is not configured on this backend.":"Could not sign in. Check that the backend is running and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function handleGoogleSuccess(credentialResponse) {
    setBusy(true);
    setError("");
    try {
      await api.post(
        "/auth/google",
        { credential: credentialResponse.credential },
        authOptions
      );
      navigate(destination, { replace: true });
    } catch (err) {
      const status = err?.response?.status;
      setError(
        status === 401
          ? "Google sign-in failed. Please try again."
          : status === 503
          ? "Google sign-in is not configured on this backend."
          : "Unable to sign in with Google right now."
      );
    } finally {
      setBusy(false);
    }
  }
  return <div className="entry-page"><EntryHeader signIn/><main className="entry-wrap">
    <section className="entry-login">
      <div className="entry-login-intro"><span className="entry-kicker">SALES WORKSPACE</span><h1>Welcome back.</h1><p>Sign in to open the dashboard, sales predictions, and CRM tools.</p></div>
      <form className="entry-form" onSubmit={signIn}><h2>Sign in</h2><p>Use your existing demo account.</p>
        <label>Email <input name="email" type="email" autoComplete="username" required/></label>
        <label>Password <input name="password" type="password" autoComplete="current-password" maxLength={256} required/></label>
        {error && <p className="entry-error" role="alert">{error}</p>}
        <button className="entry-primary" type="submit" disabled={busy}>{busy?"Signing in…":"Continue to workspace →"}</button>
        <div style={{ display: "flex", justifyContent: "center", marginTop: "12px" }}>
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => setError("Google sign-in was cancelled or failed.")}
          />
        </div>
      </form>
    </section>
  </main></div>;
}

export function WorkspaceShell({theme,onToggleTheme,onClearDataset}) {
  const location = useLocation();
  const [gate,setGate] = useState("loading");
  const [email,setEmail] = useState("");
  const [attempt,retry] = useState(0);
  const [logoutBusy,setLogoutBusy] = useState(false);
  const [logoutError,setLogoutError] = useState(false);
  useEffect(()=>{
    const check = new AbortController();
    let active = true;
    api.get("/auth/me",{...authOptions,signal:check.signal})
      .then(({data})=>{if(active){if(typeof data?.email!=="string"||!data.email){setGate("error");return;}setEmail(data.email);setGate("allowed");}})
      .catch(err=>{if(active)setGate(err?.response?.status===401?"denied":"error");});
    const signedOut = ()=>{active=false;check.abort();onClearDataset(null);setGate("denied");};
    window.addEventListener(cleared,signedOut);
    return ()=>{active=false;check.abort();window.removeEventListener(cleared,signedOut);};
  },[attempt,onClearDataset]);
  async function signOut() {
    setLogoutBusy(true);
    setLogoutError(false);
    try {
      await api.post("/auth/logout",null,authOptions);
      window.dispatchEvent(new Event(cleared));
    } catch {
      setLogoutError(true);
    } finally {
      setLogoutBusy(false);
    }
  }
  if (gate==="denied") return <Navigate to="/login" replace state={{from:location.pathname+location.search}}/>;
  if (gate!=="allowed") return <div className="entry-page"><EntryHeader/><main className="entry-wrap">
    <section className="entry-preview">{gate==="loading"?<p role="status">Checking sign-in…</p>:<><h1>Can’t verify sign-in</h1><p role="alert">Check that the local backend is running, then retry.</p><button className="entry-primary" type="button" onClick={()=>{setGate("loading");retry(x=>x+1);}}>Retry</button></>}</section>
  </main></div>;
  return <div className="app-container" data-theme={theme}>
    <Navbar/>
    <div className="app-workspace"><WorkspaceTopbar email={email} darkMode={theme==="dark"} onToggleTheme={onToggleTheme} onSignOut={signOut} signingOut={logoutBusy}/>{logoutError&&<p className="workspace-page field-error" role="alert">Could not sign out. Try again.</p>}<Outlet/></div>
  </div>;
}
