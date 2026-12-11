import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LeadsPage from "./pages/LeadsPage";
import EmailGenerator from "./components/outreach/EmailGenerator";
import ConversationsPage from "./pages/ConversationPage";
import CrmIntegrationPage from "./pages/CrmIntegrationPage";
import CrmActivityPage from "./pages/CrmActivityPage";
import PresentationWorkspace from "./pages/PresentationWorkspace";
import { Home, Login, WorkspaceShell } from "./pages/EntryPages";
import "./App.css";

const THEME_KEY = "sales-forecasting-theme";
function readTheme() {
  try { return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; }
  catch { return "light"; }
}

export default function App() {
  const [theme,setTheme] = useState(readTheme);
  const [salesDataset,setSalesDataset] = useState(null);
  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try { localStorage.setItem(THEME_KEY,nextTheme); } catch { /* use the current session */ }
  }
  return <BrowserRouter>
    <Routes>
      <Route path="/" element={<Home/>}/>
      <Route path="/login" element={<Login/>}/>
      <Route element={<WorkspaceShell theme={theme} onToggleTheme={toggleTheme} onClearDataset={setSalesDataset}/>}>
        <Route path="/workspace" element={<Navigate to="/Dashboard/" replace/>}/>
        <Route path="/Leads/" element={<LeadsPage/>}/>
        <Route path="/outreach/" element={<EmailGenerator/>}/>
        <Route path="/outreach/:leadId" element={<EmailGenerator/>}/>
        <Route path="/conversations" element={<ConversationsPage/>}/>
        <Route path="/conversations/:leadId" element={<ConversationsPage/>}/>
        <Route path="/crm" element={<CrmIntegrationPage/>}/>
        <Route path="/Dashboard/" element={<PresentationWorkspace view="dashboard" dataset={salesDataset}/>}/>
        <Route path="/sales-prediction" element={<PresentationWorkspace view="prediction" dataset={salesDataset} onDataset={setSalesDataset}/>}/>
        <Route path="/strategic-info" element={<PresentationWorkspace view="strategy" dataset={salesDataset}/>}/>
        <Route path="/crm/activity" element={<CrmActivityPage/>}/>
        <Route path="/crm-activity" element={<CrmActivityPage/>}/>
      </Route>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </BrowserRouter>;
}
