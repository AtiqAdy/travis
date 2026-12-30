// src/components/admin/AdminSidebar.jsx
import { NavLink, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import {
  LayoutDashboard, TrendingUp, Radio, MapPin, SlidersHorizontal,
  UserCheck, LogOut, ShieldCheck,
} from "lucide-react";
import { auth } from "../../firebase";
import useDb from "../../hooks/useDb";

const links = [
  { to: "/admin/overview",   label: "Overview",         icon: LayoutDashboard },
  { to: "/admin/trends",     label: "Trend Analysis",   icon: TrendingUp },
  { to: "/admin/sensors",    label: "Sensor Nodes",     icon: Radio },
  { to: "/admin/locations",  label: "Locations",        icon: MapPin },
  { to: "/admin/thresholds", label: "Thresholds",       icon: SlidersHorizontal },
  { to: "/admin/approvals",  label: "Access Approvals", icon: UserCheck },
];

function Sidebar({ open, onClose }) {
  const navigate = useNavigate();

  // Red badge = number of pending access requests
  const { data: users } = useDb("users");
  const pending = Object.values(users || {}).filter(
    (u) => u.role_id !== "role_admin" && (u.approval_status || "pending") === "pending"
  ).length;

  const logout = async () => {
    await signOut(auth);
    navigate("/admin/login");
  };

  // On phones, close the drawer after choosing a page
  const closeOnMobile = () => {
    if (window.innerWidth < 768) onClose();
  };

  const row = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium";
  const idle = "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800";

  return (
    <>
      {/* Phone only: dim backdrop, tap to close */}
      {open && (
        <div onClick={onClose} className="fixed inset-0 top-20 z-20 bg-black/30 md:hidden" />
      )}

      <aside
        className={`fixed bottom-0 left-0 top-20 z-30 flex w-64 flex-col border-r border-slate-200 bg-white p-3 transition-transform duration-200 dark:border-slate-700 dark:bg-slate-900 md:sticky md:bottom-auto md:h-[calc(100vh-5rem)] md:shrink-0 ${
          open ? "translate-x-0" : "-translate-x-full md:hidden"
        }`}
      >
        {/* 'admin' button -> admin account page */}
        <NavLink
          to="/admin/dashboard"
          onClick={closeOnMobile}
          className={({ isActive }) =>
            `mb-4 flex items-center gap-3 rounded-xl bg-slate-100 p-3 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 ${
              isActive ? "ring-2 ring-slate-900 dark:ring-white" : ""
            }`
          }
        >
          <ShieldCheck size={18} />
          <div>
            <p className="text-sm font-semibold">admin</p>
            <p className="text-xs text-slate-500 dark:text-slate-300">Administrator</p>
          </div>
        </NavLink>

        <nav className="flex flex-col gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={closeOnMobile}
              className={({ isActive }) =>
                `${row} ${isActive ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : idle}`
              }
            >
              <Icon size={18} />
              <span className="flex-1">{label}</span>
              {to.endsWith("approvals") && pending > 0 && (
                <span className="rounded-full bg-red-600 px-2 text-xs font-bold text-white">{pending}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <button onClick={logout} className={`${row} ${idle} mt-auto`}>
          <LogOut size={18} /> Sign out
        </button>
      </aside>
    </>
  );
}

export default Sidebar;