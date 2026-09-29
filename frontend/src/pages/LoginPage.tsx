import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthCard, AuthInput, AuthPasswordInput, AuthSubmit, Divider, GoogleButton } from '../components/AuthCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errMessage } from '../services/api';

export function LoginPage() {
  const { user, login, quickLogin } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);

  useEffect(() => {
    if (user) {
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/', { replace: true });
    }
  }, [user, navigate, location.state]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('error');
    if (err) {
      toast(decodeURIComponent(err), 'error');
      const url = new URL(window.location.href);
      url.searchParams.delete('error');
      window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : '') + url.hash);
    }
  }, [toast]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email.trim(), password.trim());
      toast('Welcome back!', 'success');
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Sign in failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickLogin = async () => {
    setQuickBusy(true);
    try {
      await quickLogin();
      toast('Welcome to HappyHub! ⚡ ចូលប្រើជោគជ័យ', 'success');
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Quick sign in failed'), 'error');
    } finally {
      setQuickBusy(false);
    }
  };

  return (
    <AuthCard
      mode="login"
      title="Welcome Back"
      footer={
        <>
          New here?{' '}
          <Link to="/register">
            Create an account
          </Link>
        </>
      }
    >
      {/* 1-Click Fast Instant Login - No verification required */}
      <div className="mx-auto max-w-[560px] mb-5">
        <button
          type="button"
          onClick={handleQuickLogin}
          disabled={quickBusy}
          className="w-full py-3 px-4 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.98] transition shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2"
        >
          <span>⚡</span>
          <span>{quickBusy ? 'កំពុងបង្កើតគណនី...' : 'ចូលរហ័ស 1-Click (មិនបាច់ផ្ទៀងផ្ទាត់)'}</span>
        </button>
      </div>

      <div className="mx-auto max-w-[560px] mb-5">
        <Divider label="ឬ ចូលដោយប្រើគណនី" />
      </div>

      <form onSubmit={submit} className="mx-auto max-w-[560px] space-y-6">
        <AuthInput
          icon="email"
          type="text"
          placeholder="Username ឬ Email (ឧ. user_3064fd ឬ guest_...)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
        />
        <AuthPasswordInput
          placeholder="Password / ពាក្យសម្ងាត់"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
        <div className="-mt-3 text-right">
          <Link to="/forgot-password" className="text-xs font-semibold text-pink-300 hover:text-pink-100 transition">
            Forgot password? / ភ្លេចពាក្យសម្ងាត់?
          </Link>
        </div>
        <AuthSubmit busy={busy}>Login</AuthSubmit>
      </form>
      <Divider label="OR / ឬ" />
      <div className="mx-auto max-w-[560px]">
        <GoogleButton label="Continue with Google / ចូលដោយប្រើ Google" />
      </div>
    </AuthCard>
  );
}
