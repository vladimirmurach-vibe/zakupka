import { Link, Outlet, useLocation } from "react-router-dom"

import { Button } from "@/components/ui/button"
import useAuth from "@/hooks/useAuth"
import { cn } from "@/lib/utils"

const navItems = [
  { to: "/", label: "Закупки" },
  { to: "/drafts", label: "Черновики" },
  { to: "/purchase/new", label: "Новая закупка" },
]

export function AppLayout() {
  const { pathname } = useLocation()
  const { user, logout } = useAuth()

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <nav className="flex flex-wrap items-center gap-2">
            {navItems.map((item) => (
              <Button
                key={item.to}
                variant={pathname === item.to ? "default" : "ghost"}
                size="sm"
                asChild
              >
                <Link to={item.to}>{item.label}</Link>
              </Button>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {user?.email}
            </span>
            <Button variant="outline" size="sm" onClick={logout}>
              Выйти
            </Button>
          </div>
        </div>
      </header>
      <main className={cn("mx-auto max-w-4xl px-4 py-6")}>
        <Outlet />
      </main>
    </div>
  )
}
