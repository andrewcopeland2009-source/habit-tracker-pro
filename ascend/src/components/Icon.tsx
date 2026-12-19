import {
  Activity, ArrowDownLeft, ArrowUpRight, Apple, Bed, Bike, BookOpen, Brain, Briefcase, Brush, Calendar, Camera, Car, Check,
  Circle, Clock, Code, Coffee, Coins, CreditCard, Dumbbell, Droplet, Flame, Footprints, Gamepad2, GraduationCap, Hammer,
  Heart, HeartPulse, Home, LineChart, Megaphone, Moon, MoonStar, Music, Leaf, Palette, PenLine, PiggyBank, Pill, Plane,
  ShoppingBag, ShoppingCart, Smartphone, Smile, Sparkles, Sun, Target, Timer, TrendingUp, Trophy, Users, Utensils, Wallet,
  Wind, Wrench, Zap, Languages, Mountain, Shirt, Baby, Dog, type LucideIcon,
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  activity: Activity, 'arrow-down-left': ArrowDownLeft, 'arrow-up-right': ArrowUpRight, apple: Apple, bed: Bed, bike: Bike,
  'book-open': BookOpen, brain: Brain, briefcase: Briefcase, brush: Brush, calendar: Calendar, camera: Camera, car: Car,
  check: Check, circle: Circle, clock: Clock, code: Code, coffee: Coffee, coins: Coins, 'credit-card': CreditCard,
  dumbbell: Dumbbell, droplet: Droplet, flame: Flame, footprints: Footprints, gamepad: Gamepad2,
  'graduation-cap': GraduationCap, hammer: Hammer, heart: Heart, 'heart-pulse': HeartPulse, home: Home,
  'line-chart': LineChart, megaphone: Megaphone, moon: Moon, 'moon-star': MoonStar, music: Music, leaf: Leaf,
  palette: Palette, pen: PenLine, 'piggy-bank': PiggyBank, pill: Pill, plane: Plane, 'shopping-bag': ShoppingBag,
  cart: ShoppingCart, phone: Smartphone, smile: Smile, sparkles: Sparkles, sun: Sun, target: Target, timer: Timer,
  'trending-up': TrendingUp, trophy: Trophy, users: Users, utensils: Utensils, wallet: Wallet, wind: Wind,
  wrench: Wrench, zap: Zap, languages: Languages, mountain: Mountain, shirt: Shirt, baby: Baby, dog: Dog,
};

export const COLORS = ['#34d399', '#2dd4bf', '#60a5fa', '#818cf8', '#a78bfa', '#c084fc', '#f0abfc', '#f87171', '#fb923c', '#f59e0b', '#fbbf24', '#a3e635', '#e5e7eb'];

export function Icon({ name, size = 18, className, strokeWidth = 1.9 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  const C = ICONS[name] ?? Circle;
  return <C size={size} className={className} strokeWidth={strokeWidth} aria-hidden />;
}

/** Rounded tile holding an icon tinted with the item's color. */
export function IconTile({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[11px]"
      style={{ width: size, height: size, background: color + '1f', color }}
    >
      <Icon name={name} size={Math.round(size * 0.5)} />
    </span>
  );
}
