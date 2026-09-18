import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthCard, AuthInput, AuthPasswordInput, AuthSubmit, Divider, GoogleButton, SocialButton } from '../components/AuthCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errMessage } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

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
      await login(email, password);
      toast('Welcome back!', 'success');
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Sign in failed'), 'error');
    } finally {
      setBusy(false);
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
      <form onSubmit={submit} className="mx-auto max-w-[560px] space-y-6">
        <AuthInput
          icon="email"
          type="email"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
        <AuthPasswordInput
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
        <div className="-mt-3 text-right">
          <Link to="/forgot-password" className="text-sm font-semibold text-pink-200 hover:text-pink-100">
            Forgot password?
          </Link>
        </div>
        <AuthSubmit busy={busy}>Login</AuthSubmit>
      </form>
      <Divider label="OR" />
      <div className="mx-auto flex max-w-[560px] gap-5">
        <GoogleButton label="Continue with Google" />
        <SocialButton provider="facebook" label="Continue with Facebook" />
        <SocialButton provider="apple" label="Continue with Apple" />
      </div>
    </AuthCard>
  );
}
