import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";
import "./App.css";
import App from "./App.jsx";
import Layout from "./components/Layout.jsx";
import About from "./pages/About.jsx";
import Community from "./pages/Community.jsx";
import Contact from "./pages/Contact.jsx";
import DownloadApp from "./pages/DownloadApp.jsx";
import FAQs from "./pages/FAQs.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import Login from "./pages/Login.jsx";
import LocationSetup from "./pages/LocationSetup.jsx";
import Register from "./pages/Register.jsx";
import Workspace from "./pages/Workspace.jsx";
import NotFound from "./pages/NotFound.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { LanguageProvider } from "./context/LanguageContext.jsx";
import { UIProvider } from "./context/UIContext.jsx";

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <LanguageProvider>
          <UIProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<App />} />
              <Route path="about" element={<About />} />
              <Route path="community" element={<Community />} />
              <Route path="download" element={<DownloadApp />} />
              <Route path="contact" element={<Contact />} />
              <Route path="faqs" element={<FAQs />} />
              <Route path="login" element={<Login />} />
              <Route path="forgot-password" element={<ForgotPassword />} />
              <Route path="register" element={<Register />} />
              <Route path="setup-location" element={<LocationSetup />} />
              <Route path="dashboard/*" element={<Workspace />} />
              <Route path="workspace/*" element={<Workspace />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
          </UIProvider>
        </LanguageProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
