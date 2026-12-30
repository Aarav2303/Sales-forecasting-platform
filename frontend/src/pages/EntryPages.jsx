import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import api from "../api/client";
import { API_BASE } from "../api/baseUrl";
import Navbar, { WorkspaceTopbar, usePipelineSource } from "../components/Navbar";
import "./EntryPages.css";

const authOptions = {withCredentials:true};
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
const cleared = "sales-workspace-signed-out";
const brand = <><span className="entry-mark" aria-hidden="true">↗</span> Sales Forecasting</>;

function EntryHeader({signIn=false}) {
  return <header className="entry-header"><Link className="entry-brand" to="/">{brand}</Link>{signIn
    ? <Link className="entry-secondary" to="/">Back to home</Link>
    : <Link className="entry-secondary" to="/login">Sign in</Link>}</header>;
}

export function Home() {
  const [preview,setPreview]=useState("prioritize");
  const [motionPaused,setMotionPaused]=useState(false);
  const views={prioritize:{label:"Prioritize leads",title:"Make the next follow-up obvious",copy:"Inspect recorded lead signals, see what is missing, and choose a sensible next step.",panel:<><div className="home-mock-kpis"><span><strong>High</strong> priority</span><span><strong>Ready</strong> for outreach</span></div><div className="home-mock-row"><b>Northstar Analytics</b><em>High · 8/9</em></div><div className="home-mock-row"><b>Riverbend Retail</b><em>Ready · 5/9</em></div></>},draft:{label:"Draft outreach",title:"Start with facts already recorded",copy:"Open an editable outreach template sourced from lead details and rule-based next actions.",panel:<><div className="home-email-line">To: avery@example.com</div><div className="home-email-line">Subject: Next steps for Northstar</div><p className="home-email-copy">Hello Avery,\n\nI’m reaching out to introduce SalesGenie and learn whether a short conversation would be useful.</p></>},pipeline:{label:"Track pipeline",title:"Compare demand with capacity",copy:"Explore forecast months, capacity plans, and expected-close pipeline without changing the underlying records.",panel:<><div className="home-pipeline-bar"><span>Jan</span><i style={{width:"48%"}}/></div><div className="home-pipeline-bar"><span>Feb</span><i style={{width:"68%"}}/></div><div className="home-pipeline-bar"><span>Mar</span><i style={{width:"82%"}}/></div></>}};
  const active=views[preview];
  return <div className="entry-page entry-home"><EntryHeader/><main className="entry-wrap home-wrap"><section className="home-hero" data-motion-paused={motionPaused}><div className="home-motion" aria-hidden="true"><svg viewBox="0 0 720 480"><g className="home-motion-ring"><circle cx="545" cy="202" r="156"/><circle cx="545" cy="202" r="118"/><path d="M545 20v42m0 280v42M363 202h42m280 0h-42M416 73l30 30m198 198 30 30M674 73l-30 30M446 301l-30 30"/></g><g className="home-motion-dots"><circle cx="545" cy="46" r="5"/><circle cx="700" cy="202" r="4"/><circle cx="545" cy="358" r="5"/><circle cx="390" cy="202" r="4"/></g></svg></div><button className="home-motion-toggle" type="button" aria-pressed={motionPaused} onClick={()=>setMotionPaused(value=>!value)}>{motionPaused?"Play motion":"Pause motion"}</button><div><span className="entry-kicker">SALESGENIE / SALES INTELLIGENCE</span><h1>Know which leads to follow up with next.</h1><p>Bring lead context, outreach preparation, and forecast planning into one focused workspace.</p><Link className="entry-primary" to="/login">Open your workspace <span aria-hidden="true">→</span></Link><small>Start with the data you already record.</small></div><div className="home-orbit" aria-hidden="true"><span>Lead context</span><span>Next action</span><span>Pipeline view</span><div>SG</div></div></section><section className="home-product"><div className="home-product-intro"><span className="entry-kicker">ONE WORKSPACE, THREE DECISIONS</span><h2>Keep the work moving without losing the context.</h2><p>SalesGenie is designed around the practical questions that come before a follow-up—not hard-coded claims or opaque scores.</p><div className="home-tabs" role="tablist" aria-label="Product preview views">{Object.entries(views).map(([key,view])=><button key={key} type="button" role="tab" aria-selected={preview===key} onClick={()=>setPreview(key)}>{view.label}</button>)}</div></div><div className="home-mock" role="tabpanel" aria-label={active.label}><div className="home-mock-top"><span>SALESGENIE</span><span>Preview</span></div><h3>{active.title}</h3><p>{active.copy}</p><div className="home-mock-body">{active.panel}</div><small>Illustrative workspace view</small></div></section><section className="home-capabilities"><article><span>01</span><h2>Lead priority you can inspect</h2><p>See recorded signals, missing context, and a suggested next action.</p></article><article><span>02</span><h2>Outreach you can edit</h2><p>Start from a labeled template, then make the message your own.</p></article><article><span>03</span><h2>Forecasts you can compare</h2><p>Use capacity plans and pipeline views to prepare for the months ahead.</p></article></section></main></div>;
}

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
          ? "Invalid Google token."
          : status === 403
          ? "This Google account is not authorized for SalesGenie, or the sign-in origin is invalid."
          : status === 404 || status === 503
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
        {googleEnabled && (
          <>
            <p className="entry-divider">or</p>
            {googleClientId ? (
              <div style={{ display: "flex", justifyContent: "center" }}>
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => setError("Google sign-in failed. Please try again.")}
                />
              </div>
            ) : (
              <a className="entry-secondary" href={`${API_BASE}/auth/google/login`}>Continue with Google</a>
            )}
            <small>Only authorized Google test accounts can create a new workspace.</small>
          </>
        )}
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
