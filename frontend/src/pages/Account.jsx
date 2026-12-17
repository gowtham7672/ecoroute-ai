import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import {
  Button,
  Card,
  Input,
  Select,
  ErrorState,
  Badge,
  PageHeader,
  Spinner,
} from "../components/ui";
import { Brand } from "./Home";
import { useAuth } from "../context/AuthContext";
import api, { updateUser, clearSession } from "../api/client";
import { Load, message } from "../hooks/data";

const bytes = (s) => new TextEncoder().encode(s).length;
function rules(s) {
  return {
    "12+ characters": s.length >= 12,
    Uppercase: /[A-Z]/.test(s),
    Lowercase: /[a-z]/.test(s),
    Digit: /[0-9]/.test(s),
    "At most 72 UTF-8 bytes": bytes(s) <= 72,
  };
}
export function PasswordInput({ name, label, fresh }) {
  const [visible, toggle] = useState(false);
  const [value, set] = useState("");
  return (
    <div>
      <div className="relative">
        <Input
          label={label}
          className="rounded-lg border border-slate-300 p-3 pr-12"
          required
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          onChange={(e) => set(e.target.value)}
        />
        <button
          type="button"
          className="absolute bottom-3 right-3"
          aria-label={(visible ? "Hide " : "Show ") + label}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {fresh && name !== "confirm" && (
        <div className="flex flex-wrap gap-x-3 text-xs mt-2">
          {Object.entries(rules(value)).map(([key, ok]) => (
            <span key={key} className={ok ? "text-primary" : "text-slate-600"}>
              {ok ? "✓" : "○"} {key}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
export function AccountForm({ mode, person, done }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const change = mode === "change",
    profile = mode === "profile",
    signIn = mode === "login",
    worker = mode === "worker";
  async function submit(e) {
    e.preventDefault();
    const input = Object.fromEntries(new FormData(e.currentTarget));
    const { confirm, ...body } = input;
    setError("");
    if (
      body.fullName !== undefined &&
      (body.fullName.trim().length < 2 || /\p{Cc}/u.test(body.fullName))
    )
      return setError("Enter a name with 2–120 printable characters.");
    if (
      body.email &&
      !/^(?!\.)(?!.*\.\.)([A-Z0-9_'+.\-]*)[A-Z0-9_+\-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i.test(
        body.email,
      )
    )
      return setError("Enter a valid email address.");
    if (body.phone === "") body.phone = null;
    if (worker && !body.wardId)
      return setError("Select a ward before continuing.");
    if (worker) body.wardId = Number(body.wardId);
    const value = body.newPassword ?? body.password;
    if (bytes(body.currentPassword || body.password || "") > 72)
      return setError("Password exceeds 72 bytes.");
    if (!profile && !signIn) {
      if (!Object.values(rules(value)).every(Boolean))
        return setError("Meet all password requirements.");
      if (value !== confirm) return setError("Passwords must match.");
      if (change && body.currentPassword === value)
        return setError("Choose a different new password.");
    }
    setBusy(true);
    try {
      if (signIn) await login(body);
      else if (worker) {
        await api.post("/admin/workers", body);
        toast.success("Worker created");
        done();
      } else if (profile) {
        updateUser((await api.patch("/auth/profile", body)).data.data.user);
        toast.success("Profile saved");
      } else if (change) {
        await api.patch("/auth/change-password", body);
        clearSession();
        toast.success("Password changed. Log in again.");
        navigate("/login", { replace: true });
      } else {
        await register(body);
        toast.success("Citizen account created. Please log in.");
        navigate("/login");
      }
    } catch (e) {
      setError(
        e.response?.status === 409 && !worker
          ? "Email already registered. Try logging in."
          : message(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      {!change && !signIn && (
        <Input
          label="Full name"
          required
          name="fullName"
          minLength={2}
          maxLength={120}
          defaultValue={person?.fullName}
        />
      )}
      {!change && !profile && (
        <Input
          type="email"
          required
          label="Email"
          name="email"
          maxLength={254}
        />
      )}
      {!change && !signIn && (
        <Input
          label="Phone (optional, 7–15 digits, optional +)"
          type="tel"
          name="phone"
          pattern="\+?[0-9]{7,15}"
          defaultValue={person?.phone ?? ""}
        />
      )}
      {worker && (
        <>
          <Input
            required
            label="Employee code (letters, numbers, _ or -)"
            pattern="[A-Za-z0-9_\-]{1,40}"
            name="employeeCode"
          />
          <Load url="/wards">
            {(wards) => (
              <Select required label="Ward" name="wardId">
                <option value="">Choose a ward</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                    {!!w.isDemo ? " · Demo" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Load>
        </>
      )}
      {change && (
        <PasswordInput label="Current password" name="currentPassword" />
      )}
      {!profile && (
        <PasswordInput
          label={
            change ? "New password" : worker ? "Initial password" : "Password"
          }
          fresh={!signIn}
          name={change ? "newPassword" : "password"}
        />
      )}
      {!profile && !signIn && (
        <PasswordInput label="Confirm password" fresh name="confirm" />
      )}
      {error && <ErrorState>{error}</ErrorState>}
      <Button loading={busy}>
        {
          {
            login: "Log in",
            register: "Create citizen account",
            worker: "Create worker",
            profile: "Save changes",
            change: "Change password and sign out",
          }[mode]
        }
      </Button>
    </form>
  );
}
export function AuthPage({ mode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (user)
    return (
      <Navigate replace to={"/" + user.role.toLowerCase() + "/dashboard"} />
    );
  const login = mode === "login";
  return (
    <main className="workspace max-w-md mx-auto px-4 py-12 stack">
      <Brand />
      <Card>
        <PageHeader title={login ? "Welcome back" : "Citizen registration"} />
        <AccountForm mode={mode} />
        <Link
          className="textlink block mt-6"
          to={login ? "/register" : "/login"}
        >
          {login ? "Create a citizen account" : "Already registered? Log in"}
        </Link>
      </Card>
    </main>
  );
}
export function Profile() {
  return (
    <Load url="/auth/me">
      {({ user }) => (
        <div className="panels items-start">
          <Card>
            <Badge>
              {user.role} · {user.isActive ? "Active" : "Inactive"}
            </Badge>
            <p className="my-4">{user.email}</p>
            <AccountForm mode="profile" person={user} />
          </Card>
          <Card>
            <h2>Security</h2>
            <p className="mb-4">
              Changing your password revokes all refresh sessions.
            </p>
            <AccountForm mode="change" />
          </Card>
        </div>
      )}
    </Load>
  );
}
