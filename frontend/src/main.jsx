import { AuthProvider } from "./context/AuthContext";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "@fontsource-variable/inter";
import "leaflet/dist/leaflet.css";
import "./index.css";
import App from "./App";
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
    <Toaster />
  </BrowserRouter>,
);
