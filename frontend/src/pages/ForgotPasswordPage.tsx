import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthCard, AuthInput, AuthSubmit } from '../components/AuthCard';
import { useToast } from '../context/ToastContext';
import { api, errMessage } from '../services/api';

export function ForgotPasswordPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setSent(true);
      toast(res.data.message, 'success');
    } catch (err) {
      toast(errMessage(err, 'Could not send reset link'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Forgot password"
      subtitle="We'll email you a link to reset it"
      footer={
        <Link to="/login" className="text-brand-600 hover:underline dark:text-brand-400">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          If an account exists for that email, a reset link is on its way. In local development
          without SMTP configured, the link is printed in the backend server console.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <AuthInput
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          <AuthSubmit busy={busy}>Send reset link</AuthSubmit>
        </form>
      )}
    </AuthCard>
  );
}
