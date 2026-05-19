import Link from "next/link";
import { appBranding } from "@stow/shared";
import clsx from "clsx";

type AppShellProps = {
  active: "new-run" | "results" | "runs";
  children: React.ReactNode;
};

const navigation = [
  { href: "/runs", key: "runs", label: "Runs" },
  { href: "/runs/new", key: "new-run", label: "Queue run" },
] as const;

const activeLabels: Record<AppShellProps["active"], string> = {
  "new-run": "Queue run",
  results: "Results",
  runs: "Runs",
};

export function AppShell({ active, children }: AppShellProps) {
  const activeItem = navigation.find((item) => item.key === active);
  const activeLabel = activeItem?.label ?? activeLabels[active];

  return (
    <div className="mx-auto w-full max-w-[1360px] px-0 pb-4 pt-0 sm:px-3 sm:pb-5 sm:pt-3 lg:px-4 lg:pb-8 lg:pt-4">
      <div
        data-testid="workspace-shell"
        className="isolate bg-[color:var(--paper)] lg:grid lg:grid-cols-[184px_minmax(0,1fr)] lg:overflow-hidden lg:border lg:border-[color:var(--line-soft)] lg:shadow-[0_18px_48px_rgba(18,24,31,0.06)]"
      >
        <details
          data-testid="workspace-mobile-nav"
          className="sticky top-0 z-20 border-b border-white/8 bg-[color:var(--rail)] lg:hidden"
        >
          <summary className="list-none cursor-pointer px-4 py-3 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-[0.6875rem] uppercase tracking-[0.24em] text-[color:var(--rail-ink-soft)]">
                  {appBranding.productName}
                </p>
                <p className="mt-1 truncate text-[0.975rem] font-semibold text-[color:var(--rail-ink)]">
                  {activeLabel}
                </p>
              </div>
              <span className="rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
                Menu
              </span>
            </div>
          </summary>

          <nav className="border-t border-white/8 px-4 pb-3">
            <ul role="list" className="space-y-1 pt-3">
              {navigation.map((item) => {
                const isActive = item.key === active;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={clsx(
                        "block rounded-[10px] px-3 py-2 text-base font-medium transition sm:text-sm",
                        isActive
                          ? "bg-[color:var(--rail-active)] text-[color:var(--rail-ink)]"
                          : "text-[color:var(--rail-ink-soft)] hover:bg-white/6 hover:text-[color:var(--rail-ink)]",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </details>

        <aside
          data-testid="workspace-sidebar"
          className="hidden min-w-0 flex-col bg-[color:var(--rail)] text-[color:var(--rail-ink)] lg:flex"
        >
          <div className="border-b border-white/8 px-4 py-4">
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              {appBranding.productName}
            </p>
            <h1 className="mt-3 text-[1.28rem] font-semibold tracking-tight text-[color:var(--rail-ink)]">
              Buy plan
            </h1>
            <p className="mt-2 max-w-[19ch] text-sm leading-6 text-[color:var(--rail-ink-soft)]">
              Queue the supplier, inspect the blocker, release the order.
            </p>
          </div>

          <nav className="px-3 py-4">
            <p className="px-3 pb-2 text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              Views
            </p>
            <ul role="list" className="space-y-1">
              {navigation.map((item) => {
                const isActive = item.key === active;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={clsx(
                        "block rounded-[10px] px-3 py-2 text-sm font-medium transition",
                        isActive
                          ? "bg-[color:var(--rail-active)] text-[color:var(--rail-ink)]"
                          : "text-[color:var(--rail-ink-soft)] hover:bg-white/6 hover:text-[color:var(--rail-ink)]",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-auto border-t border-white/8 px-4 py-4">
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-[color:var(--rail-ink-soft)]">
              Run shape
            </p>
            <p className="mt-2 text-sm leading-6 text-[color:var(--rail-ink-soft)]">
              Core inputs in. One order out.
            </p>
          </div>
        </aside>

        <main
          data-testid="workspace-main"
          className="min-w-0 overflow-x-hidden bg-[color:var(--paper)]"
        >
          <div className="min-w-0 px-4 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-5">
            <div className="mx-auto min-w-0 max-w-[1140px] space-y-4 lg:space-y-5">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
