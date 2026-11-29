import { Link } from "react-router-dom";
import "./account-paths.css";

export default function AccountPaths({ register = false, manager = false }) {
  return <nav className="account-paths" aria-label="Account type">
    <Link to={register ? "/register" : "/login"} aria-current={!manager ? "page" : false} className={!manager ? "selected" : ""}>Driver</Link>
    <Link to="/login?account=manager" aria-current={manager ? "page" : false} className={manager ? "selected" : ""}>Manager</Link>
  </nav>;
}

