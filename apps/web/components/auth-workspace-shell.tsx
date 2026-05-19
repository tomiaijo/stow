"use client";

type AuthWorkspaceShellProps = {
  children: React.ReactNode;
  context: React.ReactNode;
};

export function AuthWorkspaceShell({ children, context }: AuthWorkspaceShellProps) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1120px] items-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div
        data-testid="auth-shell"
        className="w-full bg-[color:var(--panel-strong)] lg:grid lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:overflow-hidden lg:border lg:border-[color:var(--line-soft)] lg:shadow-[0_22px_56px_rgba(12,20,28,0.08)]"
      >
        <aside
          data-testid="auth-context-rail"
          className="hidden min-w-0 border-b border-[color:var(--line-soft)] bg-[color:var(--rail)] px-8 py-9 text-[color:var(--rail-ink)] lg:block lg:border-b-0 lg:border-r lg:border-r-white/8 lg:px-10 lg:py-10"
        >
          {context}
        </aside>

        <section
          data-testid="auth-main-panel"
          className="min-w-0 bg-[color:var(--panel-strong)] px-0 py-0 lg:px-10 lg:py-10"
        >
          {children}
        </section>
      </div>
    </div>
  );
}
