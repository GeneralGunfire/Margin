import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "./index.css";
import "@/lib/appearance";
import { AuthProvider, useAuth } from "@/lib/auth";
import Splash from "@/components/Splash";
import Layout from "@/components/Layout";
import StorageAlert from "@/components/StorageAlert";
import Profiles from "@/pages/Profiles";
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const CalendarPage = lazy(() => import("@/pages/CalendarPage"));
const Library = lazy(() => import("@/pages/Library"));
const LessonPage = lazy(() => import("@/pages/LessonPage"));
const PastPapers = lazy(() => import("@/pages/PastPapers"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));

function Protected() {
  const { profile, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Splash />;
  if (!profile) return <Navigate to="/profiles" state={{ from: loc.pathname + loc.search }} replace />;
  return <Layout key={profile.id} />; // remount so no screen keeps the other profile's data
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/profiles" replace />} />
      <Route path="/profiles" element={<Profiles />} />
      <Route element={<Protected />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/library" element={<Library />} />
        <Route path="/library/:subject" element={<Library />} />
        <Route path="/library/:subject/:topic" element={<Library />} />
        <Route path="/library/:subject/:topic/:lesson" element={<LessonPage />} />
        <Route path="/papers" element={<PastPapers />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/profiles" replace />} />
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <StorageAlert />
        <Suspense fallback={<Splash />}>
          <App />
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);

