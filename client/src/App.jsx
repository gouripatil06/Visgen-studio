import { Navigate, Route, Routes } from "react-router-dom";
import { Topbar } from "./components/Topbar.jsx";
import { ConfirmProvider } from "./components/ConfirmDialog.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import { CreatePage } from "./pages/CreatePage.jsx";
import { GalleryPage } from "./pages/GalleryPage.jsx";
import { HistoryPage } from "./pages/HistoryPage.jsx";

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <div className="vg-app-shell">
          <div className="vg-orbs" aria-hidden>
            <div className="vg-orb vg-orb-purple" />
            <div className="vg-orb vg-orb-teal" />
            <div className="vg-orb vg-orb-pink" />
          </div>
          <div className="relative z-10 flex min-h-0 min-h-full flex-col">
            <Topbar />
            <div className="flex min-h-0 flex-1 flex-col">
              <Routes>
                <Route path="/" element={<Navigate to="/create" replace />} />
                <Route path="/create" element={<CreatePage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/history" element={<HistoryPage />} />
              </Routes>
            </div>
          </div>
        </div>
      </ConfirmProvider>
    </ToastProvider>
  );
}
