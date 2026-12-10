"use client"

import { Suspense, use } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { Library, ListMusic, LogOut, Monitor, Moon, Music4, RefreshCw, Sun } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { createClient } from "@/lib/supabase/client"
import { clearGoogleAccessToken } from "@/lib/google/access-token"
import { signInWithGoogle } from "@/lib/google/sign-in"
import { cn } from "@/lib/utils"

export type ShellUser = {
  name: string
  email: string
  avatarUrl: string | null
}

const NAV_ITEMS = [
  { href: "/library", label: "Biblioteca", icon: Library },
  { href: "/setlists", label: "Setlists", icon: ListMusic },
] as const

function Avatar({ user, className }: { user: ShellUser; className?: string }) {
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
  return user.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={user.avatarUrl}
      alt=""
      referrerPolicy="no-referrer"
      className={cn("size-8 rounded-full object-cover", className)}
    />
  ) : (
    <span
      className={cn(
        "flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground",
        className
      )}
    >
      {initials || "?"}
    </span>
  )
}

function UserMenu({ userPromise, showDetails = false }: { userPromise: Promise<ShellUser>; showDetails?: boolean }) {
  const user = use(userPromise)
  const router = useRouter()
  const { theme, setTheme } = useTheme()

  async function signOut() {
    clearGoogleAccessToken()
    await createClient().auth.signOut()
    router.replace("/login")
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center gap-3 rounded-lg p-1.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          showDetails && "w-full"
        )}
        aria-label="Menu da conta"
      >
        <Avatar user={user} />
        {showDetails && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={showDetails ? "top" : "bottom"} className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Tema</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={(v) => setTheme(String(v))}>
            <DropdownMenuRadioItem value="light">
              <Sun /> Claro
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <Moon /> Escuro
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <Monitor /> Sistema
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signInWithGoogle(window.location.pathname)}>
          <RefreshCw /> Reconectar Google Drive
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => void signOut()}>
          <LogOut /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Logo() {
  return (
    <Link href="/library" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Music4 className="size-4" />
      </span>
      ScoreFlow
    </Link>
  )
}

function UserMenuFallback({ showDetails = false }: { showDetails?: boolean }) {
  return (
    <div className="flex items-center gap-3 p-1.5">
      <Skeleton className="size-8 rounded-full" />
      {showDetails && (
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3 w-36" />
        </div>
      )}
    </div>
  )
}

type NavVariant = "sidebar" | "tabbar"

function NavLinks({ variant, pathname }: { variant: NavVariant; pathname?: string }) {
  const isActive = (href: string) => Boolean(pathname && (pathname === href || pathname.startsWith(`${href}/`)))

  return NAV_ITEMS.map(({ href, label, icon: Icon }) => (
    <Link
      key={href}
      href={href}
      aria-current={isActive(href) ? "page" : undefined}
      className={cn(
        variant === "sidebar"
          ? "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          : "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground",
        isActive(href) && (variant === "sidebar" ? "bg-muted text-foreground" : "text-foreground")
      )}
    >
      <Icon className={variant === "sidebar" ? "size-4" : "size-5"} />
      {label}
    </Link>
  ))
}

function ActiveNavLinks({ variant }: { variant: NavVariant }) {
  return <NavLinks variant={variant} pathname={usePathname()} />
}

export function AppShell({
  userPromise,
  children,
}: {
  userPromise: Promise<ShellUser>
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-1">
      {/* Desktop / tablet landscape */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar p-4 lg:flex">
        <div className="px-2 py-1">
          <Logo />
        </div>
        <nav className="mt-8 flex flex-col gap-1">
          <Suspense fallback={<NavLinks variant="sidebar" />}>
            <ActiveNavLinks variant="sidebar" />
          </Suspense>
        </nav>
        <div className="mt-auto">
          <Suspense fallback={<UserMenuFallback showDetails />}>
            <UserMenu userPromise={userPromise} showDetails />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile / tablet portrait */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
          <Logo />
          <Suspense fallback={<UserMenuFallback />}>
            <UserMenu userPromise={userPromise} />
          </Suspense>
        </header>

        <main className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</main>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <Suspense fallback={<NavLinks variant="tabbar" />}>
            <ActiveNavLinks variant="tabbar" />
          </Suspense>
        </nav>
      </div>
    </div>
  )
}
