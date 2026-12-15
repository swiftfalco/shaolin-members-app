import { Link } from "react-router-dom";

function Dashboard() {
  return (
    <div className="dashboard-container">

      <Link
        to="/reviews"
        className="dashboard-card"
      >
        <div className="dashboard-card-title">
          🥋 Techniques & Notes
        </div>

        <div className="dashboard-card-description">
          View current progress with technique reviews and record notes
        </div>
      </Link>

      <Link
        to="/memberDetails"
        className="dashboard-card"
      >
        <div className="dashboard-card-title">
          🔍 Member Information
        </div>

        <div className="dashboard-card-description">
          Review and update your details
        </div>
      </Link>

      <div className="support-text">
        For assistance or to report an issue,
        please send an email to
        {" "}
        <a href="mailto:support@skfvictoria.com">
          support@skfvictoria.com
        </a>
      </div>
    </div>
  );
}

export default Dashboard;