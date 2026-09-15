import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthCard, AuthInput, AuthSubmit, Divider, GoogleButton } from '../components/AuthCard';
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
      title="Sign in"
      subtitle="Welcome back to VideoHub"
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="text-brand-600 hover:underline dark:text-brand-400">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleButton label="Continue with Google" />
      <Divider label="or with email" />
      <form onSubmit={submit} className="space-y-3">
        <AuthInput
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
        <AuthInput
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
        <div className="text-right">
          <Link to="/forgot-password" className="text-xs text-brand-600 hover:underline dark:text-brand-400">
            Forgot password?
          </Link>
        </div>
        <AuthSubmit busy={busy}>Sign in</AuthSubmit>
      </form>
    </AuthCard>
  );
}
