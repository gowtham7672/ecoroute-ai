import { Routes, Route, Navigate } from "react-router-dom";
import Home from "./pages/Home";
import Status from "./pages/Status";
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {import.meta.env.DEV && (
        <Route path="/system-status" element={<Status />} />
      )}
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  );
}
