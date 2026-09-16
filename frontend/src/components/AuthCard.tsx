import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'register';
type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  icon?: 'email' | 'lock' | 'user';
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29v-3.1H1.29a12 12 0 0 0 0 10.78l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.6 4.58 1.8l3.44-3.44A11.98 11.98 0 0 0 12 0 12 12 0 0 0 1.29 6.61l4 3.1c.94-2.84 3.59-4.94 6.71-4.94z"
      />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.07C24 5.43 18.63 0 12 0S0 5.43 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.5h3.05V9.4c0-3.03 1.79-4.7 4.53-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.27h3.33l-.53 3.5h-2.8V24C19.61 23.1 24 18.1 24 12.07z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M16.54 12.88c-.03-3.02 2.47-4.47 2.58-4.54-1.41-2.06-3.6-2.34-4.38-2.37-1.86-.19-3.63 1.1-4.57 1.1-.95 0-2.41-1.07-3.96-1.04-2.04.03-3.92 1.19-4.97 3.02-2.12 3.68-.54 9.13 1.53 12.11 1.01 1.46 2.22 3.1 3.81 3.04 1.52-.06 2.1-.99 3.95-.99 1.84 0 2.36.99 3.97.96 1.64-.03 2.68-1.49 3.68-2.96 1.16-1.69 1.64-3.33 1.67-3.41-.04-.02-3.19-1.22-3.22-4.92zM13.52 4.01c.84-1.02 1.41-2.43 1.25-3.84-1.21.05-2.68.81-3.55 1.83-.78.9-1.46 2.34-1.27 3.72 1.35.1 2.73-.69 3.57-1.71z" />
    </svg>
  );
}

function InputIcon({ icon }: { icon?: AuthInputProps['icon'] }) {
  if (!icon) return null;
  const paths = {
    email: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m4 7 8 6 8-6" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      className="pointer-events-none h-5 w-5 text-zinc-500"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      {paths[icon]}
    </svg>
  );
}

export function GoogleButton({ label }: { label: string }) {
  const { signInWithGoogle } = useAuth();
  return (
    <button
      type="button"
      onClick={signInWithGoogle}
      className="flex h-14 flex-1 items-center justify-center rounded-xl bg-zinc-800/95 text-white shadow-inner shadow-white/5 transition hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-pink-300"
      aria-label={label}
    >
      <GoogleIcon />
    </button>
  );
}

export function SocialButton({ provider, label }: { provider: 'facebook' | 'apple'; label: string }) {
  return (
    <button
      type="button"
      disabled
      className="flex h-14 flex-1 cursor-not-allowed items-center justify-center rounded-xl bg-zinc-800/95 text-white opacity-80 shadow-inner shadow-white/5"
      aria-label={label}
      title={`${label} is not configured yet`}
    >
      {provider === 'facebook' ? <FacebookIcon /> : <AppleIcon />}
    </button>
  );
}

export function AuthCard({
  mode,
  title,
  subtitle,
  children,
  footer,
}: {
  mode?: AuthMode;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const location = useLocation();
  const locationState = location.state as { from?: string } | null;
  const activeMode = mode ?? (location.pathname === '/register' ? 'register' : 'login');

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-pink-500 px-4 py-6 sm:py-8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.35),transparent_34%),linear-gradient(135deg,rgba(244,114,182,0.8)_0%,rgba(219,39,119,0.42)_48%,rgba(236,72,153,0.7)_100%)]" />
      <div className="absolute inset-0 opacity-[0.22] [background-image:linear-gradient(rgba(255,255,255,0.16)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.16)_1px,transparent_1px)] [background-size:44px_44px]" />
      <div className="relative w-full max-w-[680px] overflow-hidden rounded-[32px] border border-white/10 bg-zinc-950/92 px-5 py-7 text-zinc-100 shadow-2xl shadow-black/60 backdrop-blur sm:px-12 sm:py-9">
        <Link
          to="/"
          aria-label="Close and return home"
          className="absolute left-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800/90 text-zinc-400 transition hover:bg-zinc-700 hover:text-white focus:outline-none focus:ring-2 focus:ring-pink-300"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </Link>
        <div className="pointer-events-none absolute right-0 top-0 h-24 w-32 rounded-bl-[54px] bg-gradient-to-br from-zinc-700/70 via-zinc-900/90 to-black shadow-[-12px_12px_28px_rgba(255,255,255,0.08)_inset]" />

        <div className="mx-auto mb-9 grid h-16 max-w-80 grid-cols-2 rounded-2xl bg-zinc-800/80 p-2 text-sm font-bold text-zinc-500 shadow-inner shadow-black/50">
          <Link
            to="/register"
            state={locationState}
            className={`flex items-center justify-center rounded-xl transition ${
              activeMode === 'register'
                ? 'bg-gradient-to-b from-pink-200 to-pink-500 text-white shadow-[0_0_22px_rgba(236,72,153,0.32)]'
                : 'hover:text-zinc-200'
            }`}
          >
            Sign Up
          </Link>
          <Link
            to="/login"
            state={locationState}
            className={`flex items-center justify-center rounded-xl transition ${
              activeMode === 'login'
                ? 'bg-gradient-to-b from-pink-200 to-pink-500 text-white shadow-[0_0_22px_rgba(236,72,153,0.32)]'
                : 'hover:text-zinc-200'
            }`}
          >
            Login
          </Link>
        </div>

        <h1 className="text-center text-4xl font-medium text-pink-100">{title}</h1>
        {subtitle && <p className="mx-auto mt-4 max-w-md text-center text-sm font-medium text-zinc-500">{subtitle}</p>}
        <div className="mx-auto my-7 h-px max-w-[420px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        {children}
      </div>
      <p className="sr-only">{footer}</p>
    </div>
  );
}

export function AuthInput({ icon, className = '', ...props }: AuthInputProps) {
  return (
    <label className={`flex h-14 items-center gap-4 rounded-xl border border-transparent bg-zinc-800/95 px-6 text-zinc-100 transition focus-within:border-pink-400 focus-within:shadow-[0_0_0_1px_rgba(244,114,182,0.45)] ${className}`}>
      <InputIcon icon={icon} />
      <input
        {...props}
        className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-zinc-500"
      />
    </label>
  );
}

export function AuthPasswordInput({ icon = 'lock', className = '', ...props }: AuthInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <label className={`flex h-14 items-center gap-4 rounded-xl border border-transparent bg-zinc-800/95 px-6 text-zinc-100 transition focus-within:border-pink-400 focus-within:shadow-[0_0_0_1px_rgba(244,114,182,0.45)] ${className}`}>
      <InputIcon icon={icon} />
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-zinc-500"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="text-zinc-500 transition hover:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          {visible ? (
            <>
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </>
          ) : (
            <>
              <path d="m3 3 18 18" />
              <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" />
              <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a19.7 19.7 0 0 1-3.1 4.1" />
              <path d="M6.2 6.8C3.5 8.6 2 12 2 12a19.7 19.7 0 0 0 5.2 5.6A9.4 9.4 0 0 0 12 19c1 0 1.9-.1 2.8-.4" />
            </>
          )}
        </svg>
      </button>
    </label>
  );
}

export function AuthSubmit({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="h-16 w-full rounded-2xl bg-gradient-to-b from-pink-200 via-pink-400 to-pink-600 text-lg font-extrabold text-white shadow-[0_16px_34px_rgba(236,72,153,0.24)] transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-pink-100 disabled:cursor-wait disabled:opacity-70"
    >
      {busy ? 'Please wait…' : children}
    </button>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-8">
      <div className="h-px flex-1 bg-white/8" />
      <span className="text-sm font-bold uppercase text-pink-100">{label}</span>
      <div className="h-px flex-1 bg-white/8" />
    </div>
  );
}
