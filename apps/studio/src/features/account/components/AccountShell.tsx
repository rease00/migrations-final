import React from "react";
import { cardInsetClass, surfaceClass } from "./AccountShared";
import {
  User,
  ShieldCheck,
  CreditCard,
  Activity,
  Settings2,
  LifeBuoy,
  ChevronRight,
  ArrowLeft,
  RotateCw,
  LogOut,
} from "lucide-react";
import { useNavigate } from "react-router";
import { AccountTabKey } from "../model/tabs";

interface AccountShellProps {
  isDarkUi: boolean;
  activeTab: AccountTabKey;
  setTab: (tab: AccountTabKey) => void;
  children: React.ReactNode;
  userDisplayName: string;
  userEmail: string;
  planName: string;
  embeddedMode?: boolean;
}

const TAB_CONFIG: Array<{
  key: AccountTabKey;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "account", label: "Overview", icon: <User size={16} /> },
  { key: "billing", label: "Billing", icon: <CreditCard size={16} /> },
  { key: "usage", label: "Usage", icon: <Activity size={16} /> },
  { key: "security", label: "Security", icon: <ShieldCheck size={16} /> },
  { key: "preferences", label: "Preferences", icon: <Settings2 size={16} /> },
  { key: "support", label: "Support", icon: <LifeBuoy size={16} /> },
];

export const AccountShell: React.FC<AccountShellProps> = ({
  isDarkUi,
  activeTab,
  setTab,
  children,
  userDisplayName,
  userEmail,
  planName,
  embeddedMode = false,
}) => {
  const navigate = useNavigate();

  return (
    <div
      className={`w-full flex flex-col gap-3 lg:gap-4 ${embeddedMode ? "" : "p-2 md:p-4 max-w-[1100px] mx-auto"}`}
    >
      {/* Smart Adaptive Header */}
      {!embeddedMode && (
        <header
          className={`flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b ${isDarkUi ? "border-white/5" : "border-slate-200"}`}
        >
          <div className="flex items-center gap-3 lg:gap-4">
            <button
              onClick={() => navigate(-1)}
              className={`group flex items-center justify-center h-8 w-8 rounded-lg border transition-all ${isDarkUi ? "bg-slate-950/40 border-white/5 text-slate-400 hover:text-white hover:bg-slate-900/60 hover:border-white/10" : "bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 hover:shadow-sm"}`}
              title="Back"
            >
              <ArrowLeft
                size={18}
                className="group-hover:-translate-x-0.5 transition-transform"
              />
            </button>
            <div className="h-10 w-10 rounded-xl text-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-[0_10px_25px_-5px_rgba(6,182,212,0.4)] ring-1 ring-white/20 transition-all">
              <User size={18} />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tighter transition-all text-white">
                Account Center
              </h1>
              <p
                className={`text-xs font-bold uppercase tracking-widest ${isDarkUi ? "text-slate-500" : "text-slate-400"}`}
              >
                {userEmail}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => window.location.reload()}
              className={`flex items-center justify-center h-8 w-8 rounded-lg border transition-all ${isDarkUi ? "bg-white/5 border-white/5 text-slate-400 hover:text-white" : "bg-white border-slate-200 text-slate-500 hover:text-slate-900 shadow-sm"} active:rotate-180 duration-500`}
              title="Synchronize"
            >
              <RotateCw size={14} />
            </button>
            <div
              className={`flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-black uppercase tracking-[0.2em] ${cardInsetClass(isDarkUi)} shadow-inner`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
              {planName}
            </div>
          </div>
        </header>
      )}

      <div
        className={`grid gap-4 lg:gap-6 lg:grid-cols-[170px_1fr] lg:items-start`}
      >
        {/* Managed Sidebar Navigation */}
        <nav
          className={`flex flex-row lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 scrollbar-hide`}
        >
          {TAB_CONFIG.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setTab(tab.key)}
                className={`group flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-black transition-all whitespace-nowrap lg:w-full ${
                  active
                    ? isDarkUi
                      ? "bg-slate-950/80 text-white shadow-xl ring-1 ring-white/10"
                      : "bg-slate-900 text-white shadow-md"
                    : isDarkUi
                      ? "text-slate-500 hover:bg-white/5 hover:text-slate-200"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                }`}
              >
                <span
                  className={`p-1 rounded-lg transition-all ${active ? "bg-cyan-500 text-white shadow-[0_0_15px_rgba(6,182,212,0.4)] scale-110" : "bg-black/10 opacity-40 group-hover:opacity-100 group-hover:scale-105 group-hover:text-cyan-400"}`}
                >
                  {React.isValidElement(tab.icon)
                    ? React.cloneElement(tab.icon, {
                        size: 12,
                      } as Record<string, unknown>)
                    : tab.icon}
                </span>
                <span className="tracking-tight uppercase tracking-widest text-xs">
                  {tab.label}
                </span>
                {active && (
                  <ChevronRight
                    size={14}
                    className="ml-auto hidden lg:block opacity-30"
                  />
                )}
              </button>
            );
          })}

          <div className="mt-4 pt-4 border-t border-white/5 hidden lg:block" />

          <button
            onClick={() => {
              window.location.href = "/logout";
            }}
            className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-black transition-all whitespace-nowrap lg:w-full text-rose-500/60 hover:text-rose-500 hover:bg-rose-500/5 hover:border-rose-500/20 border border-transparent`}
          >
            <span className="p-1.5 rounded-lg bg-rose-500/5 opacity-40 group-hover:opacity-100 group-hover:scale-105 transition-all">
              <LogOut size={14} />
            </span>
            <span className="tracking-widest uppercase">Sign Out</span>
          </button>
        </nav>

        {/* Dynamic Content Area */}
        <main className="min-w-0 min-h-0">
          <div
            className={`rounded-xl border transition-all ${surfaceClass(isDarkUi)} ${embeddedMode ? "p-3 md:p-4" : "p-3 md:p-5"}`}
          >
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
