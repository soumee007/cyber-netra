"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ClipboardList,
  BookOpen,
  Bot,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  Laptop,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Network,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Swords,
  X,
  Workflow,
} from "lucide-react";

import { useAuth } from "@/components/AuthContext";
import { LANGUAGES, LangCode, t } from "@/lib/i18n";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, language, setLanguage, enable3D, setEnable3D, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  const navItems = [
    { href: "/dashboard", label: t(language, "overview"), icon: LayoutDashboard },
    { href: "/dashboard/casebridge", label: t(language, "casebridge"), icon: ClipboardList },
    { href: "/dashboard/devices", label: t(language, "devices"), icon: Laptop },
    { href: "/dashboard/netra", label: t(language, "netra"), icon: Eye },
    { href: "/dashboard/vulnerabilities", label: t(language, "vulnerabilities"), icon: ShieldAlert },
    { href: "/dashboard/threats", label: t(language, "threats"), icon: Globe },
    { href: "/dashboard/security-modules", label: t(language, "securityModules"), icon: Network },
    { href: "/dashboard/citizens", label: t(language, "citizenSafety"), icon: ShieldCheck },
    { href: "/dashboard/recovery", label: t(language, "recoveryOs"), icon: Workflow },
    { href: "/dashboard/ai-copilot", label: t(language, "copilot"), icon: Bot },
    { href: "/dashboard/lab", label: t(language, "lab"), icon: Swords },
    { href: "/dashboard/cybersos", label: t(language, "cybersos"), icon: Activity },
    { href: "/dashboard/academy", label: t(language, "academy"), icon: GraduationCap },
    { href: "/dashboard/reports", label: t(language, "reports"), icon: FileText },
    { href: "/dashboard/privacy", label: t(language, "privacy"), icon: Lock },
    { href: "/dashboard/admin", label: t(language, "admin"), icon: Settings },
    { href: "/dashboard/docs", label: t(language, "docs"), icon: BookOpen },
  ].filter((item) => item.label.toLowerCase().includes(navSearch.toLowerCase()));

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-cyan-300 font-mono">
        Verifying Cyber NETRA session...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-midnight text-slate-100">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-68 glass-panel border-r border-cyan-500/20 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-cyan-500 to-violet-600 flex items-center justify-center">
              <Image src="/cyber-netra/images/vajra-netra-emblem.png" alt="" width={2048} height={832} className="h-full w-full rounded-lg object-cover" />
            </div>
            <div>
              <div className="text-xs font-bold tracking-wider text-white">Cyber NETRA</div>
              <div className="text-[10px] font-mono text-cyan-300 uppercase">{user.role}</div>
            </div>
          </Link>
          <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search modules..."
              className="w-full rounded-lg bg-slate-950/90 border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-gradient-to-r from-cyan-500/20 to-violet-500/20 border border-cyan-400/40 text-cyan-200"
                    : "text-slate-300 hover:bg-slate-900/80 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2">
          <div className="text-[11px] text-slate-400 truncate px-1">{user.email}</div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 py-2 text-xs text-slate-300 hover:border-rose-400 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 glass-panel border-b border-slate-800/80 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden text-slate-300">
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm font-semibold text-white">Security Command Centre</div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LangCode)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-slate-200"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setEnable3D(!enable3D)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300"
            >
              3D: {enable3D ? "ON" : "OFF"}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
