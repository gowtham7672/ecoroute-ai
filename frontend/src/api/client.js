import toast from "react-hot-toast";
import axios from "axios";
const options = {
  baseURL: import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api",
  timeout: 15000,
  withCredentials: true,
};
const api = axios.create(options);
// Cookie operations use their own client so a rejected refresh never retries itself.
const auth = axios.create(options);
let session = null,
  pending = null;
const listeners = new Set();
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const currentUser = () => session?.user ?? null;
function setSession(value) {
  session = value;
  listeners.forEach((fn) => fn());
  return currentUser();
}
export function refresh() {
  if (!pending) {
    pending = auth
      .post("/auth/refresh")
      .then((r) => setSession(r.data.data))
      .catch((error) => {
        if (session) toast.error("Session ended. Please sign in again.");
        setSession(null);
        throw error;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}
export async function login(input) {
  await pending?.catch(() => {});
  const response = await auth.post("/auth/login", input);
  return setSession(response.data.data);
}
export async function register(input) {
  return (await auth.post("/auth/register", input)).data.data.user;
}
export async function logout() {
  await pending?.catch(() => {});
  await auth.post("/auth/logout");
  setSession(null);
}
api.interceptors.request.use((config) => {
  if (
    !config.url.startsWith("/") ||
    config.url.startsWith("//") ||
    config.baseURL !== options.baseURL
  )
    throw Error("Expected an Express API path");
  if (session && !config.url.startsWith("/health"))
    config.accountId = session.user.id;
  if (session && config.accountId)
    config.headers.Authorization = "Bearer " + session.accessToken;
  return config;
});
api.interceptors.response.use(undefined, async (error) => {
  const config = error.config;
  if (
    error.response?.status !== 401 ||
    !session ||
    !config?.headers.Authorization ||
    config.retried ||
    error.response.data?.error === "Invalid credentials"
  )
    throw error;
  config.retried = true;
  if (config.headers.Authorization === "Bearer " + session.accessToken)
    await refresh();
  if (session?.user.id !== config.accountId) throw error;
  return api(config);
});
export default api;
export function updateUser(user) {
  if (session?.user.id === user.id) setSession({ ...session, user });
}
export function clearSession() {
  setSession(null);
}
