import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import LeadsPage from "./pages/LeadsPage";
import MeetingSummary from "./components/MeetingSummary";
import EmailGenerator from "./components/outreach/EmailGenerator";
import ConversationsPage from "./pages/ConversationPage";
import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <div className="app-container">
        <Navbar />
        <Routes>
          <Route path="/" element={<Navigate to="/Leads/" replace />} />
          <Route path="/Leads/" element={<LeadsPage />} />
          <Route path="/outreach/" element={<EmailGenerator />} />
          <Route path="/outreach/:leadId" element={<EmailGenerator />} />
          <Route path="/Conversations/" element={<ConversationsPage />} />
          <Route path="/Conversations/:leadId" element={<ConversationsPage />} />
          <Route path="/conversations" element={<ConversationsPage />} />
          <Route path="/conversations/:leadId" element={<MeetingSummary />} />
          <Route path="/conversations/:leadId" element={<ConversationsPage />} />
          <Route path="/Dashboard/" element={<h1>Dashboard</h1>} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
