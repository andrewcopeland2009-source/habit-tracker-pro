import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, Orbit, HeartPulse, Dumbbell, Landmark, Briefcase, Timer, Brain, Users, CheckCheck, Sprout, Target, Scale,
  FlaskConical, Stethoscope, History, MoonStar, Settings, FileText,
} from "lucide-react";

export interface NavItem { n: string; href: string; label: string; icon: LucideIcon; module?: string; keywords?: string }
export const NAV: NavItem[] = [
  { n: "01", href: "/", label: "Command Center", icon: LayoutDashboard, keywords: "dashboard home overview" },
  { n: "02", href: "/core", label: "Life Core", icon: Orbit, keywords: "3d visualization network playback" },
  { n: "03", href: "/health", label: "Health & Recovery", icon: HeartPulse, module: "health", keywords: "sleep bedtime energy recovery meals" },
  { n: "04", href: "/performance", label: "Physical Performance", icon: Dumbbell, module: "performance", keywords: "exercise training workout sets reps" },
  { n: "05", href: "/finance", label: "Financial Intelligence", icon: Landmark, module: "finance", keywords: "money transactions budget net worth savings bills" },
  { n: "06", href: "/business", label: "Business Operations", icon: Briefcase, module: "business", keywords: "revenue profit roas orders" },
  { n: "07", href: "/productivity", label: "Productivity", icon: Timer, module: "productivity", keywords: "focus time screen tasks learning" },
  { n: "08", href: "/wellbeing", label: "Mental Wellbeing", icon: Brain, module: "wellbeing", keywords: "mood stress journal reflection" },
  { n: "09", href: "/social", label: "Social Development", icon: Users, module: "social", keywords: "conversations friends family communication" },
  { n: "10", href: "/habits", label: "Habit Management", icon: CheckCheck, module: "habits", keywords: "habits streaks consistency cessation" },
  { n: "11", href: "/longevity", label: "Longevity Factors", icon: Sprout, module: "longevity", keywords: "long-term health factors evidence" },
  { n: "12", href: "/goals", label: "Goal Management", icon: Target, module: "goals", keywords: "goals milestones dependencies" },
  { n: "13", href: "/benchmarks", label: "Benchmark Intelligence", icon: Scale, module: "benchmarks", keywords: "benchmarks reference population recommendations" },
  { n: "14", href: "/lab", label: "Optimization Lab", icon: FlaskConical, module: "lab", keywords: "simulation scenarios experiments what if" },
  { n: "15", href: "/diagnostics", label: "System Diagnostics", icon: Stethoscope, keywords: "diagnostics patterns correlations" },
  { n: "16", href: "/timeline", label: "Historical Timeline", icon: History, keywords: "history events playback compare reports" },
  { n: "17", href: "/checkin", label: "Nightly Check-In", icon: MoonStar, keywords: "entry log today telemetry input" },
  { n: "18", href: "/settings", label: "Settings", icon: Settings, keywords: "preferences data backup privacy appearance" },
];
export const EXTRA_NAV: NavItem[] = [{ n: "R", href: "/reports", label: "Reports", icon: FileText, keywords: "weekly monthly report print pdf" }];
