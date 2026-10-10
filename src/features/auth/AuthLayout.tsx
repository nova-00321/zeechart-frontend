import type { ReactNode } from 'react';

/** The frame of the Sign in and Sign up pages: the name, then one card in the middle. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page px-gutter py-10">
      <p className="mb-6 text-title text-ink">
        Zee<span className="text-accent-strong">Chart</span>
      </p>
      <main className="w-full max-w-sm rounded-xl border border-line bg-card p-6 shadow-card">
        <h1 className="text-lead font-semibold text-balance text-ink">{title}</h1>
        <p className="mt-1 text-body text-ink-muted">{subtitle}</p>
        <div className="mt-5">{children}</div>
      </main>
      <p className="mt-5 text-body text-ink-muted">{footer}</p>
    </div>
  );
}

/** A message about the whole form (a refused sign-in, no connection), read out when it appears. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-body text-danger"
    >
      {message}
    </p>
  );
}
