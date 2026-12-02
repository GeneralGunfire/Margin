import { Suspense, useEffect, useLayoutEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, FileText, LayoutDashboard, LibraryBig, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, X, type LucideIcon } from "lucide-react";
import { Wordmark, WordmarkShort } from "@/components/Logo";
import { useAuth } from "@/lib/auth";
import { useAvatarUrl } from "@/hooks/useAvatarUrl";
import { cn } from "@/lib/utils";
import ReadAloud from "@/components/ReadAloud";

const RAIL = "margin_sidebar_open";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/library", label: "Library", icon: LibraryBig },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/papers", label: "Past Papers", icon: FileText },
];

function Avatar() {
  const { profile } = useAuth();
  const url = useAvatarUrl(profile?.avatar_url);
  const initials = profile?.public_tag || profile?.display_name?.slice(0, 2).toUpperCase() || "?";
  return (
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-[11px] font-semibold text-foreground ring-1 ring-border">
      {url ? <img src={url} alt="" className="size-full object-cover" /> : initials}
    </span>
  );
}

function NavItem({ to, label, icon: Icon, collapsed, active }: { to: string; label: string; icon: LucideIcon; collapsed: boolean; active: boolean }) {
  return (
    <Link
      to={to}
      title={collapsed ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-xl text-[13px] transition-colors",
        collapsed ? "mx-auto size-10 justify-center" : "h-10 px-3",
        active ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

/** App shell: a floating rounded sidebar on desktop (collapses to icons), a slim top bar and drawer on mobile. */
export default function Layout() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const { signOut, profile } = useAuth();

  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(RAIL) !== "0";
    } catch {
      return true;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useLayoutEffect(() => {
    if (!hash) window.scrollTo({ top: 0, left: 0 });
  }, [pathname, hash]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(RAIL, open ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [open]);

  const isActive = (to: string) => pathname === to || pathname.startsWith(to + "/");

  const handleSignOut = async () => {
    navigate("/login", { replace: true });
    await signOut();
  };

  const panel = (collapsed: boolean, mobile = false) => (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-card/50 p-2">
      {/* Brand + collapse */}
      <div className={cn("flex items-center", collapsed ? "flex-col gap-2 pt-2" : "h-12 justify-between px-2")}>
        <Link to="/dashboard" className="flex items-center gap-2.5 rounded-lg" aria-label="Margin home">
          <WordmarkShort />
          {!collapsed && <Wordmark />}
        </Link>
        {mobile ? (
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground">
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={`${collapsed ? "Expand" : "Collapse"} sidebar (Ctrl+B)`}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {collapsed ? <PanelLeftOpen className="size-4" aria-hidden="true" /> : <PanelLeftClose className="size-4" aria-hidden="true" />}
          </button>
        )}
      </div>

      {/* Links */}
      <nav aria-label="Primary" className="mt-4 flex flex-1 flex-col gap-1">
        {NAV.map((i) => (
          <NavItem key={i.to} {...i} collapsed={collapsed} active={isActive(i.to)} />
        ))}
      </nav>

      {/* Footer */}
      <div className="flex flex-col gap-1 border-t border-border pt-2">
        <NavItem to="/settings" label="Settings" icon={Settings} collapsed={collapsed} active={isActive("/settings")} />
        <div className={cn("flex items-center gap-2.5 rounded-xl p-1.5", collapsed && "flex-col")}>
          <Avatar />
          {!collapsed && (
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{profile?.display_name || "Account"}</span>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-svh w-full bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar"
        className={cn("sticky top-0 hidden h-svh shrink-0 p-2 transition-[width] duration-200 ease-out md:block", open ? "w-60" : "w-[72px]")}
      >
        {panel(!open)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="ui-fade fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside aria-label="Mobile navigation" className="ui-pop relative z-10 h-full w-72 bg-background p-2">
            {panel(false, true)}
          </aside>
        </div>
      )}

      <ReadAloud />

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <Link to="/dashboard" className="flex items-center gap-2">
            <WordmarkShort className="size-8" />
            <Wordmark />
          </Link>
        </header>

        <main key={pathname} style={{ maxWidth: "var(--page-max, 68rem)" }} className="page-in mx-auto w-full flex-1 px-4 py-7 md:px-10 md:py-10">
          <Suspense fallback={<div className="h-40" aria-busy="true" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
