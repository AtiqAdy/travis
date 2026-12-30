// src/pages/admin/AdminLayout.jsx
import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { BarHeader } from "../../components/admin/PageHeader";
import Sidebar from "../../components/admin/SideBar";
import useTheme from "../../hooks/useTheme";

export default function AdminLayout() {
  const { theme, toggle } = useTheme();

  // Sidebar open/closed is remembered; first visit: open on desktop, closed on phone
  const [open, setOpen] = useState(() => {
    try {
      const saved = localStorage.getItem("travis-sidebar");
      if (saved !== null) return saved === "open";
    } catch {}
    return window.innerWidth >= 768;
  });

  useEffect(() => {
    try { localStorage.setItem("travis-sidebar", open ? "open" : "closed"); } catch {}
  }, [open]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-100">
      {/* Header is the first thing in the layout, full width, no gap above it */}
      <BarHeader
        isDark={theme === "dark"}
        onToggleTheme={toggle}
        menuOpen={open}
        onToggleMenu={() => setOpen((o) => !o)}
      />

      <div className="flex">
        <Sidebar open={open} onClose={() => setOpen(false)} />

        {/* Each admin page appears here, inside the padding */}
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}