import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import api from "../api/client";
import { API_BASE } from "../api/baseUrl";
import Navbar, { WorkspaceTopbar, usePipelineSource } from "../components/Navbar";
import "./EntryPages.css";

const authOptions = {withCredentials:true};
const cleared = "sales-workspace-signed-out";
const brand = <><span className="entry-mark" aria-hidden="true">↗</span> Sales Forecasting</>;

function EntryHeader({signIn=false}) {
  return <header className="entry-header"><Link className="entry-brand" to="/">{brand}</Link>{signIn
    ? <Link className="entry-secondary" to="/">Back to home</Link>
    : <Link className="entry-secondary" to="/login">Sign in</Link>}</header>;
}

export { default as Home } from "./Home";

export function Login() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [googleEnabled,setGoogleEnabled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const next = location.state?.from;
  const destination = typeof next==="string" && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/Dashboard/";
  useEffect(()=>{
    let active=true;
    api.get("/auth/google/config")
      .then(({data})=>{if(active)setGoogleEnabled(data?.enabled===true);})
      .catch(()=>{if(active)setGoogleEnabled(false);});
    return ()=>{active=false;};
  },[]);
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
  return <div className="entry-page"><EntryHeader signIn/><main className="entry-wrap">
    <section className="entry-login">
      <div className="entry-login-intro"><span className="entry-kicker">SALES WORKSPACE</span><h1>Welcome back.</h1><p>Sign in to open the dashboard, sales predictions, and CRM tools.</p></div>
      <form className="entry-form" onSubmit={signIn}><h2>Sign in</h2><p>Use your existing demo account.</p>
        <label>Email <input name="email" type="email" autoComplete="username" required/></label>
        <label>Password <input name="password" type="password" autoComplete="current-password" maxLength={256} required/></label>
        {error && <p className="entry-error" role="alert">{error}</p>}
        <button className="entry-primary" type="submit" disabled={busy}>{busy?"Signing in…":"Continue to workspace →"}</button>
        {googleEnabled&&<><p className="entry-divider">or</p><a className="entry-secondary" href={`${API_BASE}/auth/google/login`}>Continue with Google</a><small>Only authorized Google test accounts can create a new workspace.</small></>}
      </form>
    </section>
  </main></div>;
}

export function WorkspaceShell({theme,onToggleTheme,onClearDataset}) {
  const location = useLocation();
  const [sidebarCollapsed,setSidebarCollapsed] = useState(false);
  const glowRef = useRef(null);
  const glowFrame = useRef(0);
  function trackWorkspaceGlow(event) {
    if (window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches) return;
    const root=glowRef.current;if(!root)return;const rect=root.getBoundingClientRect();const x=((event.clientX-rect.left)/rect.width*100).toFixed(1)+"%",y=((event.clientY-rect.top)/rect.height*100).toFixed(1)+"%";
    cancelAnimationFrame(glowFrame.current);glowFrame.current=requestAnimationFrame(()=>{root.style.setProperty("--workspace-glow-x",x);root.style.setProperty("--workspace-glow-y",y);root.dataset.pointerGlow="true";});
  }
  function clearWorkspaceGlow(){const root=glowRef.current;if(root)delete root.dataset.pointerGlow;}
  const [gate,setGate] = useState("loading");
  const [email,setEmail] = useState("");
  const {source:pipelineSource,selectSource}=usePipelineSource(email);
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
  return <div ref={glowRef} className="app-container" data-theme={theme} data-sidebar-collapsed={sidebarCollapsed} onPointerMove={trackWorkspaceGlow} onPointerLeave={clearWorkspaceGlow}>
    <Navbar pipelineSource={pipelineSource} collapsed={sidebarCollapsed} onToggleCollapsed={()=>setSidebarCollapsed(value=>!value)}/>
    <div className="app-workspace"><WorkspaceTopbar pipelineSource={pipelineSource} onPipelineSource={selectSource} email={email} darkMode={theme==="dark"} onToggleTheme={onToggleTheme} onSignOut={signOut} signingOut={logoutBusy}/>{logoutError&&<p className="workspace-page field-error" role="alert">Could not sign out. Try again.</p>}<Outlet/></div>
  </div>;
}
