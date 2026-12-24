import { useCallback, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import {Deals, DemoDeals, RevenueDashboard} from "./pages/RevenueWorkspace";
import LeadsPage from "./pages/LeadsPage";
import EmailGenerator from "./components/outreach/EmailGenerator";
import ConversationsPage from "./pages/ConversationPage";
import CrmIntegrationPage from "./pages/CrmIntegrationPage";
import CrmActivityPage from "./pages/CrmActivityPage";
import PresentationWorkspace from "./pages/PresentationWorkspace";
import { Home, Login, WorkspaceShell } from "./pages/EntryPages";
import "./App.css";

const defaultPlans=()=>[{id:"lean",name:"Lean plan",capacity:115,pinned:true},{id:"buffer",name:"Buffer plan",capacity:135,pinned:true}];
const THEME_KEY = "sales-forecasting-theme";
function readTheme() {
  try { return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; }
  catch { return "light"; }
}

export default function App() {
  const [theme,setTheme] = useState(readTheme);
  const [salesDataset,setSalesDataset] = useState(null);
  const [capacityPlans,setCapacityPlans]=useState(defaultPlans);
  const [forecastHorizon,setForecastHorizon]=useState(6);
  const clearDataset=useCallback(()=>{setSalesDataset(null);setCapacityPlans(defaultPlans());setForecastHorizon(6);},[]);
  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try { localStorage.setItem(THEME_KEY,nextTheme); } catch { /* use the current session */ }
  }
  return <BrowserRouter>
    <Routes>
      <Route path="/" element={<Home/>}/>
      <Route path="/login" element={<Login/>}/>
      <Route element={<WorkspaceShell theme={theme} onToggleTheme={toggleTheme} onClearDataset={clearDataset}/>}>
        <Route path="/workspace" element={<Navigate to="/Dashboard/" replace/>}/>
        <Route path="/Leads/" element={<LeadsPage/>}/>
        <Route path="/outreach/" element={<EmailGenerator/>}/>
        <Route path="/outreach/:leadId" element={<EmailGenerator/>}/>
        <Route path="/conversations" element={<ConversationsPage/>}/>
        <Route path="/conversations/:leadId" element={<ConversationsPage/>}/>
        <Route path="/crm" element={<CrmIntegrationPage/>}/>
        <Route path="/Dashboard/" element={<RevenueDashboard/>}/>
        <Route path="/deals" element={<Deals/>}/>
        <Route path="/deals/demo" element={<DemoDeals/>}/>
        <Route path="/dashboard/demo" element={<RevenueDashboard key="demo" demo/>}/>
        <Route path="/settings" element={<CrmIntegrationPage/>}/>
        <Route path="/sales-prediction" element={<PresentationWorkspace view="prediction" dataset={salesDataset} onDataset={setSalesDataset} plans={capacityPlans} setPlans={setCapacityPlans} horizon={forecastHorizon} setHorizon={setForecastHorizon}/>}/>
        <Route path="/strategic-info" element={<PresentationWorkspace view="strategy" dataset={salesDataset} plans={capacityPlans} horizon={forecastHorizon}/>}/>
        <Route path="/crm/activity" element={<CrmActivityPage/>}/>
        <Route path="/crm-activity" element={<CrmActivityPage/>}/>
      </Route>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </BrowserRouter>;
}
