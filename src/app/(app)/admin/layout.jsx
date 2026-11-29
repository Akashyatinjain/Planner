import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Shield,
  Users,
  Briefcase,
  Map,
  BarChart3,
  FileText,
  Settings,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";

export default async function AdminLayout({ children }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const links = [
    { href: "/admin", label: "Overview", icon: Shield },
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/admin/trips", label: "Trips (Telemetry)", icon: Briefcase },
    { href: "/admin/destinations", label: "Destinations", icon: Map },
    { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/admin/logs", label: "Logs", icon: FileText },
    { href: "/admin/settings", label: "System Settings", icon: Settings },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Administration
            </p>
            <h1 className="font-display text-2xl font-bold">TripCraft AI Control Center</h1>
          </div>
        </div>
        <nav
          aria-label="Admin sections"
          className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto border-t border-border px-1 pt-3 sm:flex-wrap"
        >
          {links.map((l) => {
            const Icon = l.icon;
            return (
              <Link
                key={l.href}
                href={l.href}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <Icon className="h-3.5 w-3.5 text-primary" />
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
      {children}
    </div>
  );
}
