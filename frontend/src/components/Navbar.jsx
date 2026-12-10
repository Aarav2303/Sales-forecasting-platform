import { Link, NavLink } from "react-router-dom";

export default function Navbar({ darkMode, onToggleTheme }) {
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link className="brand" to="/Leads/">Sales Forecasting</Link>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/Leads/">Leads</NavLink>
          <NavLink to="/Outreach/">Outreach</NavLink>
          <NavLink to="/Conversations/">Conversations</NavLink>
          <NavLink to="/crm">HubSpot</NavLink>
          <NavLink to="/crm-activity">CRM Activity</NavLink>
          <NavLink to="/Dashboard/">Dashboard</NavLink>
        </nav>
        <button
          className="theme-toggle"
          type="button"
          aria-pressed={darkMode}
          onClick={onToggleTheme}
        >
          Dark mode
        </button>
      </div>
    </header>
  );
}