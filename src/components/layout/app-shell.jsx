"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Briefcase,
  PlusCircle,
  Compass,
  Bot,
  Heart,
  Bell,
  Settings,
  LifeBuoy,
  LogOut,
  Shield,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  User,
  Menu,
  ChevronRight,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn, getInitials } from "@/lib/utils";

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function AppShell({ user, unreadNotifications = 0, recentNotifications = [], children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/trips", label: "My Trips", icon: Briefcase },
    { href: "/trips/new", label: "Create Trip", icon: PlusCircle },
    { href: "/explore", label: "Explore Destinations", icon: Compass },
    { href: "/assistant", label: "AI Travel Assistant", icon: Bot },
    { href: "/saved", label: "Saved Places", icon: Heart },
    {
      href: "/notifications",
      label: "Notifications",
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : null,
    },
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/contact", label: "Help and Support", icon: LifeBuoy },
  ];

  if (user?.role === "ADMIN") {
    navItems.push({ href: "/admin", label: "Admin Console", icon: Shield });
  }

  function handleGlobalSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/trips?q=${encodeURIComponent(searchQuery.trim())}`);
    setMobileMenuOpen(false);
  }

  const breadcrumbs = pathname
    .split("/")
    .filter(Boolean)
    .map((segment, idx, arr) => ({
      label: segment.length > 18 ? `${segment.slice(0, 8)}...` : segment.replace(/-/g, " "),
      href: `/${arr.slice(0, idx + 1).join("/")}`,
    }));

  const SidebarLinkList = ({ onNavigate, isMobileDrawer = false }) => (
    <nav aria-label="Dashboard navigation" className="flex flex-1 flex-col gap-1 px-3 py-4">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/trips"
            ? pathname === "/trips" ||
              (pathname.startsWith("/trips/") && !pathname.startsWith("/trips/new"))
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary shadow-2xs dark:bg-emerald-950/70 dark:text-emerald-300"
                : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
              collapsed && !isMobileDrawer && "justify-center px-2"
            )}
            title={collapsed && !isMobileDrawer ? item.label : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobileDrawer) && <span className="flex-1 truncate">{item.label}</span>}
            {(!collapsed || isMobileDrawer) && item.badge && (
              <Badge className="px-1.5 py-0 text-[10px] tabular-nums">{item.badge}</Badge>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-card transition-all duration-200 lg:flex",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          {collapsed ? (
            <Link
              href="/dashboard"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-xs"
            >
              <Compass className="h-5 w-5" />
            </Link>
          ) : (
            <BrandLogo href="/dashboard" />
          )}
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          )}
        </div>

        <SidebarLinkList />

        <div className="space-y-1 border-t border-border p-3">
          {collapsed && (
            <Button
              variant="ghost"
              size="icon"
              className="w-full"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          )}
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className={cn(
              "flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-red-50 hover:text-destructive dark:hover:bg-red-950/40",
              collapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Dashboard Header */}
        <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 backdrop-blur-lg">
          <div className="flex h-16 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              {/* Mobile Drawer Trigger */}
              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" className="shrink-0 lg:hidden" aria-label="Open menu">
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="flex w-[86vw] max-w-xs flex-col p-0">
                  <div className="border-b border-border p-4">
                    <SheetTitle>
                      <BrandLogo href="/dashboard" showTagline />
                    </SheetTitle>
                    <form onSubmit={handleGlobalSearch} className="mt-3">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search trips, cities..."
                          className="h-10 bg-background pl-9"
                        />
                      </div>
                    </form>
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    <SidebarLinkList isMobileDrawer onNavigate={() => setMobileMenuOpen(false)} />
                  </div>
                  <div className="border-t border-border p-4">
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-2 text-destructive"
                      onClick={() => signOut({ callbackUrl: "/" })}
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </Button>
                  </div>
                </SheetContent>
              </Sheet>

              {/* Compact Mobile Brand Title / Desktop Greeting */}
              <Link href="/dashboard" className="flex items-center gap-2 sm:hidden">
                <span className="font-display text-base font-bold tracking-tight text-foreground">
                  TripCraft <span className="text-primary">AI</span>
                </span>
              </Link>

              <div className="hidden min-w-0 sm:block">
                <p className="truncate font-display text-sm font-semibold text-foreground">
                  {getTimeGreeting()}, {user?.name?.split(" ")[0] || "Traveller"}
                </p>
                <p className="text-xs text-muted-foreground">{todayFormatted}</p>
              </div>
            </div>

            {/* Global Search (Tablet/Desktop) */}
            <form onSubmit={handleGlobalSearch} className="hidden max-w-sm flex-1 md:block">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search trips, cities..."
                  className="h-9 min-h-[36px] bg-background pl-9"
                />
              </div>
            </form>

            {/* Right Actions */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Button asChild size="sm" className="gap-1.5 px-2.5 sm:px-3.5">
                <Link href="/trips/new">
                  <PlusCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">Create New Trip</span>
                  <span className="sm:hidden">New</span>
                </Link>
              </Button>

              <ThemeToggle />

              {/* Notifications Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                    <Bell className="h-4 w-4" />
                    {unreadNotifications > 0 && (
                      <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent ring-2 ring-card" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-[min(20rem,calc(100vw-1.5rem))]">
                  <DropdownMenuLabel className="flex items-center justify-between">
                    <span>Notifications</span>
                    <Link href="/notifications" className="text-xs font-medium text-primary hover:underline">
                      View all
                    </Link>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {recentNotifications.length === 0 ? (
                    <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                      You&apos;re all caught up.
                    </div>
                  ) : (
                    recentNotifications.slice(0, 4).map((n) => (
                      <DropdownMenuItem key={n.id} asChild>
                        <Link
                          href={n.actionUrl || "/notifications"}
                          className="flex flex-col items-start gap-0.5 py-2"
                        >
                          <span className="text-xs font-semibold text-foreground">{n.title}</span>
                          <span className="line-clamp-2 text-xs text-muted-foreground">
                            {n.message}
                          </span>
                        </Link>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user?.image || undefined} alt={user?.name || "User"} />
                      <AvatarFallback>{getInitials(user?.name)}</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="truncate font-medium text-foreground">{user?.name}</div>
                    <div className="truncate text-xs font-normal text-muted-foreground">
                      {user?.email}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/profile">
                      <User className="h-4 w-4" />
                      Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/settings">
                      <Settings className="h-4 w-4" />
                      Settings
                    </Link>
                  </DropdownMenuItem>
                  {user?.role === "ADMIN" && (
                    <DropdownMenuItem asChild>
                      <Link href="/admin">
                        <Shield className="h-4 w-4" />
                        Admin Console
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => signOut({ callbackUrl: "/" })}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Breadcrumb Strip */}
          {breadcrumbs.length > 0 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto whitespace-nowrap border-t border-border/60 bg-background/60 px-3 py-1.5 text-xs text-muted-foreground sm:px-6">
              <Link href="/dashboard" className="shrink-0 hover:text-foreground">
                Home
              </Link>
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb.href} className="flex shrink-0 items-center gap-1.5">
                  <ChevronRight className="h-3 w-3" />
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="font-medium capitalize text-foreground">{crumb.label}</span>
                  ) : (
                    <Link href={crumb.href} className="capitalize hover:text-foreground">
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
            </div>
          )}
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 px-3.5 py-5 pb-24 sm:px-6 sm:py-6 lg:p-8 lg:pb-8 focus:outline-none">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      >
        {[
          { href: "/dashboard", label: "Home", icon: LayoutDashboard },
          { href: "/trips", label: "Trips", icon: Briefcase },
          { href: "/trips/new", label: "Plan", icon: PlusCircle, highlight: true },
          { href: "/assistant", label: "AI", icon: Bot },
          { href: "/explore", label: "Explore", icon: Compass },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/trips"
              ? pathname === "/trips" ||
                (pathname.startsWith("/trips/") && !pathname.startsWith("/trips/new"))
              : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                  item.highlight && !active && "bg-primary/10 text-primary",
                  active && "bg-primary text-white shadow-xs"
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
