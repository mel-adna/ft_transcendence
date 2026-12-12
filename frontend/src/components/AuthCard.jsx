import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function AuthCard({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="code-grid flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-card bg-panel p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-card bg-canvas">
            <Icon size={22} className="text-white" />
          </div>
          <h1 className="code-type mt-4 text-2xl font-semibold tracking-tight text-white [--code-cover:var(--color-panel)]">{title}</h1>
          {subtitle && <p className="code-comment mt-1.5 text-[13px] text-muted">{subtitle}</p>}
        </div>

        {children}

        {footer ?? (
          <div className="mt-6 border-t border-card pt-4 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-white"
            >
              <ArrowLeft size={14} />
              Back to sign in
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
