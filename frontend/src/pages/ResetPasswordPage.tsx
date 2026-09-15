import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCard, AuthInput, AuthSubmit } from '../components/AuthCard';
import { useToast } from '../context/ToastContext';
import { api, errMessage } from '../services/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return toast('Passwords do not match', 'error');
    setBusy(true);
    try {
      const res = await api.post('/auth/reset-password', { token, password });
      toast(res.data.message, 'success');
      navigate('/login', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Could not reset password'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthCard title="Invalid link" subtitle="This reset link is missing its token" footer={<Link to="/forgot-password" className="text-brand-600 hover:underline">Request a new link</Link>}>
        <p className="text-sm text-zinc-500">Please request a fresh password reset link.</p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      subtitle="Enter it twice to confirm"
      footer={
        <Link to="/login" className="text-brand-600 hover:underline dark:text-brand-400">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <AuthInput
          type="password"
          placeholder="New password (at least 8 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
        />
        <AuthInput
          type="password"
          placeholder="Confirm new password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          autoComplete="new-password"
        />
        <AuthSubmit busy={busy}>Update password</AuthSubmit>
      </form>
    </AuthCard>
  );
}
