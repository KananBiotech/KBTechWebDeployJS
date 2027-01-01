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
import ShopApp from "./pages/ShopApp.jsx";
import Workspace from "./pages/Workspace.jsx";
import NotFound from "./pages/NotFound.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { LanguageProvider } from "./context/LanguageContext.jsx";
import { UIProvider } from "./context/UIContext.jsx";

if (typeof window !== "undefined") {
  // Disable accidental pinch-to-zoom, iOS gesture zoom, and double-tap zoom
  // so Android & iOS installed app users get a crisp locked native-app experience.
  const preventMultiTouchZoom = (e) => {
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
    }
  };
  const preventGestureZoom = (e) => {
    e.preventDefault();
  };
  let lastTouchEnd = 0;
  const preventDoubleTapZoom = (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      const target = e.target;
      if (!target?.closest?.("input, textarea, select")) {
        e.preventDefault();
      }
    }
    lastTouchEnd = now;
  };
  document.addEventListener("touchmove", preventMultiTouchZoom, { passive: false });
  document.addEventListener("gesturestart", preventGestureZoom, { passive: false });
  document.addEventListener("gesturechange", preventGestureZoom, { passive: false });
  document.addEventListener("gestureend", preventGestureZoom, { passive: false });
  document.addEventListener("touchend", preventDoubleTapZoom, { passive: false });
}

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // Expose registration so UIContext / "Check for Updates" can trigger reg.update()
        window.__kbtechSwReg = reg;

        const notifyUpdate = () => {
          window.dispatchEvent(new CustomEvent("kbtech:update-available", { detail: reg }));
        };

        // Already waiting from an earlier visit
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyUpdate();
        }

        // Detect newly downloaded updates
        reg.addEventListener("updatefound", () => {
          const nextWorker = reg.installing;
          if (!nextWorker) return;
          nextWorker.addEventListener("statechange", () => {
            if (nextWorker.state === "installed" && navigator.serviceWorker.controller) {
              notifyUpdate();
            }
          });
        });

        // Automatically check for updates when user returns to the app or reconnects
        const checkUpdate = () => reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkUpdate();
        });
        window.addEventListener("online", checkUpdate);
        window.setInterval(checkUpdate, 15 * 60 * 1000);
        checkUpdate();
      })
      .catch(() => {});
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
              <Route path="app" element={<ShopApp />} />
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
