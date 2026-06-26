import { useNavigate } from "react-router";
import { Pen, Mic, Sparkles } from "lucide-react";

const WELCOME_CARDS = [
  {
    icon: Pen,
    title: "Write your first script",
    description: "Create compelling AI voice scripts.",
    action: "/app/studio/new",
    cta: "Start writing",
  },
  {
    icon: Mic,
    title: "Browse voices",
    description: "Explore our library of AI voices.",
    action: "/app/voices",
    cta: "Browse voices",
  },
  {
    icon: Sparkles,
    title: "View pricing",
    description: "Choose a plan that fits your needs.",
    action: "/landing",
    cta: "See plans",
  },
  {
    icon: Sparkles,
    title: "Try a demo",
    description: "Hear what V-Flow AI can do.",
    action: "/",
    cta: "Listen now",
  },
];

export function StudioEmptyState() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#6ee7d4]/10">
        <Sparkles size={32} className="text-[#6ee7d4]" aria-hidden="true" />
      </div>
      <h1 className="mb-2 text-2xl font-bold text-white">
        Welcome to V-Flow AI Studio
      </h1>
      <p className="mb-8 max-w-md text-sm text-gray-400">
        You don't have any projects yet. Get started with one of these:
      </p>
      <div className="grid w-full max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
        {WELCOME_CARDS.map((card) => (
          <button
            key={card.title}
            onClick={() => navigate(card.action)}
            className="group flex flex-col items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-5 text-left transition-all hover:border-[#6ee7d4]/30 hover:bg-white/10"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#6ee7d4]/10">
              <card.icon
                size={20}
                className="text-[#6ee7d4]"
                aria-hidden="true"
              />
            </div>
            <div>
              <h3 className="font-semibold text-white group-hover:text-[#6ee7d4]">
                {card.title}
              </h3>
              <p className="mt-1 text-sm text-gray-400">{card.description}</p>
            </div>
            <span className="mt-1 text-xs font-medium text-[#6ee7d4]">
              {card.cta} →
            </span>
          </button>
        ))}
      </div>
      <button
        onClick={() => navigate("/app/studio")}
        className="mt-6 text-sm text-gray-500 hover:text-gray-300 transition-colors"
      >
        Skip for now
      </button>
    </div>
  );
}
