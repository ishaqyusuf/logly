import {
  Activity,
  BarChart3,
  BookOpen,
  FileText,
  Filter,
  LayoutDashboard,
  type LucideIcon,
  Mail,
  Radio,
  Repeat,
  Settings2,
  Smartphone,
} from "lucide-react";

export type NavigationItem = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
};

export type NavigationGroup = { label: string; items: NavigationItem[] };

/** Grouped dashboard navigation (Ledger: Analyze / Product / Workspace). */
export const navigationGroups: NavigationGroup[] = [
  {
    label: "Analyze",
    items: [
      {
        href: "/overview",
        label: "Overview",
        description: "Signals, visitors, and collection health at a glance",
        icon: LayoutDashboard,
      },
      {
        href: "/events",
        label: "Events",
        description: "Compare event names and inspect accepted signals",
        icon: Activity,
      },
      {
        href: "/pages",
        label: "Pages",
        description: "Top, entry, and exit pages or app screens",
        icon: FileText,
      },
      {
        href: "/funnels",
        label: "Funnels",
        description: "Ordered steps per visitor, with drop-off and step times",
        icon: Filter,
      },
      {
        href: "/retention",
        label: "Retention",
        description: "How many users come back after their first visit",
        icon: Repeat,
      },
      {
        href: "/live",
        label: "Live",
        description: "Watch the selected project's newest signals arrive",
        icon: Radio,
      },
    ],
  },
  {
    label: "Product",
    items: [
      {
        href: "/versions",
        label: "Versions",
        description: "How fast each mobile app release reaches active users",
        icon: Smartphone,
      },
      {
        href: "/catalog",
        label: "Catalog",
        description:
          "Every event name, its volume, owner notes and naming hints",
        icon: BookOpen,
      },
      {
        href: "/insights",
        label: "Insights",
        description: "Event, source, route, and visitor-day summaries",
        icon: BarChart3,
      },
    ],
  },
  {
    label: "Workspace",
    items: [
      {
        href: "/reports",
        label: "Reports",
        description: "Scheduled insight emails across all your projects",
        icon: Mail,
        badge: "New",
      },
      {
        href: "/settings",
        label: "Settings",
        description: "Collector and privacy defaults",
        icon: Settings2,
      },
    ],
  },
];

export const navigationItems = navigationGroups.flatMap((group) => group.items);

export function findNavigationItem(pathname: string) {
  return navigationItems.find((item) => pathname.startsWith(item.href));
}
