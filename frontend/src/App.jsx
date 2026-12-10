import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import LeadsPage from "./pages/LeadsPage";
import EmailGenerator from "./components/outreach/EmailGenerator";
import ConversationsPage from "./pages/ConversationPage";
import CrmIntegrationPage from "./pages/CrmIntegrationPage";
import CrmActivityPage from "./pages/CrmActivityPage";
import "./App.css";

const THEME_KEY = "sales-forecasting-theme";

function readTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function App() {
  const [theme, setTheme] = useState(readTheme);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try {
      localStorage.setItem(THEME_KEY, nextTheme);
    } catch {
      // The current session can still use the selected theme.
    }
  }
  return (
    <BrowserRouter>
      <div className="app-container" data-theme={theme}>
        <Navbar darkMode={theme === "dark"} onToggleTheme={toggleTheme} />
        <Routes>
          <Route path="/" element={<Navigate to="/Leads/" replace />} />
          <Route path="/Leads/" element={<LeadsPage />} />
          <Route path="/outreach/" element={<EmailGenerator />} />
          <Route path="/outreach/:leadId" element={<EmailGenerator />} />
          <Route path="/conversations" element={<ConversationsPage />} />
          <Route path="/conversations/:leadId" element={<ConversationsPage />} />
          <Route path="/crm" element={<CrmIntegrationPage />} />
          <Route path="/Dashboard/" element={<main className="workspace-page page-heading"><h1>Dashboard</h1></main>} />
          <Route path="/crm/activity" element={<CrmActivityPage />} />
          <Route path="/crm-activity" element={<CrmActivityPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
