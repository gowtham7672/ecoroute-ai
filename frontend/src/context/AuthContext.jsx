import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  currentUser,
  subscribe,
  login,
  register,
  logout,
  refresh,
} from "../api/client";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const user = useSyncExternalStore(subscribe, currentUser);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    refresh()
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
