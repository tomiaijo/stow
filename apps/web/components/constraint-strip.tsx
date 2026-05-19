type ConstraintStripProps = {
  label: string;
  value: string;
  detail: string;
};

export function ConstraintStrip({ label, value, detail }: ConstraintStripProps) {
  return (
    <section>
      <div className="flex flex-col gap-2.5 rounded-[12px] border border-[color:var(--line-soft)] bg-[color:var(--paper-strong)] px-4 py-3 sm:px-5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-1 h-7 w-1 shrink-0 rounded-full bg-[color:var(--dock)]" />
          <div className="min-w-0">
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[color:var(--sage-deep)]">
              Current limiter
            </p>
            <div className="mt-1 flex min-w-0 flex-col gap-1 lg:flex-row lg:items-baseline lg:gap-2.5">
              <h2 className="text-[1rem] font-semibold tracking-tight text-[color:var(--ink)]">
                {value}
              </h2>
              <p className="max-w-[70ch] text-sm leading-6 text-[color:var(--ink-soft)]">
                {detail}
              </p>
            </div>
          </div>
        </div>
        <div className="self-start rounded-full border border-[color:var(--line-soft)] bg-[color:var(--panel-strong)] px-3 py-1 text-[0.72rem] font-medium uppercase tracking-[0.12em] text-[color:var(--dock)]">
          {label}
        </div>
      </div>
    </section>
  );
}
