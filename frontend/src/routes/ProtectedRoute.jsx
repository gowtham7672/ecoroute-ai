import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
export default function ProtectedRoute({ roles = [], children }) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Checking session…</p>;
  if (!user || (roles.length && !roles.includes(user.role)))
    return <Navigate replace to="/" />;
  return children ?? <Outlet />;
}
