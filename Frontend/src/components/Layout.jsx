import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Navbar from "./Navbar.jsx";
import Footer from "./Footer.jsx";
import Loader from "./Loader.jsx";
import ChatBot from "./ChatBot.jsx";
import { useUI } from "../context/UIContext.jsx";

const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/setup-location"];
const DASHBOARD_PREFIXES = ["/dashboard", "/workspace"];

export default function Layout() {
  const { pathname } = useLocation();
  const { isAppMode } = useUI();
  const [loading, setLoading] = useState(true);
  const isAuthRoute = AUTH_ROUTES.includes(pathname);
  const isAppRoute =
    pathname === "/app" ||
    pathname.startsWith("/app/") ||
    pathname === "/community" ||
    pathname.startsWith("/community/");
  const isDashboardRoute = DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  // Inside installed app mode (Android, iOS, Windows app / ?mode=app),
  // redirect website home & seller routes straight to the Buy-Only E-Commerce App.
  if (isAppMode && !isAppRoute && !isAuthRoute) {
    return <Navigate to="/app" replace />;
  }

  const hideSiteChrome = isDashboardRoute || isAppRoute || isAppMode;

  return (
    <>
      {loading && !hideSiteChrome && <Loader onDone={() => setLoading(false)} />}
      {!hideSiteChrome && (
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-mint focus:px-4 focus:py-2 focus:text-ink"
        >
          Skip to content
        </a>
      )}
      {!hideSiteChrome && <Navbar />}
      <main id="main" className="min-w-0 overflow-x-clip">
        <Outlet />
      </main>
      {!isAuthRoute && !hideSiteChrome && <Footer />}
      {((!isAuthRoute && !isDashboardRoute) || isAppRoute) && (
        <ChatBot aboveBottomBar={isAppRoute} hideToggle={isAppRoute} />
      )}
    </>
  );
}
