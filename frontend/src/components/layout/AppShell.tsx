import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Briefcase,
  ClipboardCheck,
  FilePlus2,
  FileSearch,
  FileText,
  FolderCog,
  LayoutDashboard,
  LogOut,
  Menu,
  PieChart,
  Settings,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { notificationsApi } from "../../services/endpoints";
import { formatRoleLabel } from "../../utils/format";

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ["notifications"],
    queryFn: notificationsApi.list,
    refetchInterval: 30000,
    enabled: Boolean(user),
  });

  const unreadCount = notifData?.unread_count ?? 0;

  const getNavItems = (): NavItem[] => {
    if (!user) return [];
    if (user.role === "administrator") {
      return [
        { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
        { to: "/petitions", label: "All Petitions", icon: <FileText className="h-4 w-4" /> },
        { to: "/register", label: "Register Petition", icon: <FilePlus2 className="h-4 w-4" /> },
        { to: "/assignments", label: "Assignments", icon: <ClipboardCheck className="h-4 w-4" /> },
        { to: "/officials", label: "Officials", icon: <Briefcase className="h-4 w-4" /> },
        { to: "/reports", label: "Reports", icon: <PieChart className="h-4 w-4" /> },
        {
          to: "/notifications",
          label: "Notifications",
          icon: <Bell className="h-4 w-4" />,
          badge: unreadCount,
        },
        { to: "/users", label: "User Management", icon: <Users className="h-4 w-4" /> },
        { to: "/categories", label: "Categories", icon: <FolderCog className="h-4 w-4" /> },
        { to: "/settings", label: "Settings & Audit", icon: <Settings className="h-4 w-4" /> },
      ];
    }
    if (user.role === "office_staff") {
      return [
        { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
        { to: "/register", label: "Register Petition", icon: <FilePlus2 className="h-4 w-4" /> },
        { to: "/petitions", label: "Petition Records", icon: <FileText className="h-4 w-4" /> },
        { to: "/documents", label: "Document Review", icon: <FileSearch className="h-4 w-4" /> },
        { to: "/reports", label: "Reports", icon: <PieChart className="h-4 w-4" /> },
        {
          to: "/notifications",
          label: "Notifications",
          icon: <Bell className="h-4 w-4" />,
          badge: unreadCount,
        },
      ];
    }
    return [
      {
        to: "/official-dashboard",
        label: "My Dashboard",
        icon: <LayoutDashboard className="h-4 w-4" />,
      },
      { to: "/petitions", label: "My Petitions", icon: <FileText className="h-4 w-4" /> },
      {
        to: "/pending-actions",
        label: "Pending Actions",
        icon: <ClipboardCheck className="h-4 w-4" />,
      },
      {
        to: "/notifications",
        label: "Notifications",
        icon: <Bell className="h-4 w-4" />,
        badge: unreadCount,
      },
      { to: "/profile", label: "Profile", icon: <UserCircle2 className="h-4 w-4" /> },
    ];
  };

  const navItems = getNavItems();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1930] text-slate-100">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-sm">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold tracking-wide text-white">JANASEVA AI</p>
          <p className="text-[11px] text-slate-400">Petition Tracking System</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-[#2563EB] text-white"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`
            }
          >
            <span className="flex items-center gap-3">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="rounded-full bg-[#0D9488] px-2 py-0.5 text-[11px] font-semibold text-white">
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2">
        <NavLink
          to="/profile"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/10 transition-colors"
        >
          <UserCircle2 className="h-8 w-8 text-slate-300 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
            <p className="truncate text-[11px] text-slate-400">
              {user ? formatRoleLabel(user.role) : ""}
            </p>
          </div>
        </NavLink>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-red-500/20 hover:text-red-200 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F7FB]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{SidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-xs h-full">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-300 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-[#172033] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-semibold text-[#142B4A] sm:text-base">
                Administrative Petition Governance Portal
              </h1>
              <p className="text-xs text-[#64748B] hidden sm:block">
                {user?.department || "Smart Governance & Public Services"} •{" "}
                {user ? formatRoleLabel(user.role) : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NavLink
              to="/notifications"
              className="relative rounded-lg border border-slate-200 p-2 text-[#64748B] hover:bg-slate-50 hover:text-[#172033]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
            {(user?.role === "administrator" || user?.role === "office_staff") && (
              <NavLink
                to="/register"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#142B4A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B1930]"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                New Petition
              </NavLink>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
