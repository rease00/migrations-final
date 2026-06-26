import { useLocation, useNavigate } from "react-router";
import { Sparkles, Mic, Settings, User } from "lucide-react";
import { cn } from "@/ui/cn";

const NAV_ITEMS = [
  { id: "studio", label: "Studio", icon: Sparkles, path: "/app/studio" },
  { id: "voices", label: "Voices", icon: Mic, path: "/app/voices" },
  { id: "admin", label: "Admin", icon: Settings, path: "/app/admin" },
  { id: "profile", label: "Profile", icon: User, path: "/app/profile" },
];

export function MobileBottomNavBar() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-white/10 bg-[#0a0e14] px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
      role="navigation"
      aria-label="Mobile navigation"
    >
      {NAV_ITEMS.map((item) => {
        const isActive = location.pathname.startsWith(item.path);
        return (
          <button
            key={item.id}
            onClick={() => navigate(item.path)}
            className={cn(
              "flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              isActive ? "text-[#6ee7d4]" : "text-gray-400 hover:text-gray-200",
            )}
            aria-current={isActive ? "page" : undefined}
          >
            <item.icon size={20} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
