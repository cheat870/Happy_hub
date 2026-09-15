import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCard, AuthInput, AuthSubmit, Divider, GoogleButton } from '../components/AuthCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errMessage } from '../services/api';

export function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register({
        email,
        password,
        name,
        username: username.trim() || undefined,
      });
      toast('Account created. Welcome!', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Registration failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Create your account"
      subtitle="Join VideoHub to upload, follow and comment"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-brand-600 hover:underline dark:text-brand-400">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleButton label="Continue with Google" />
      <Divider label="or with email" />
      <form onSubmit={submit} className="space-y-3">
        <AuthInput placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} />
        <AuthInput
          placeholder="Username (optional)"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          maxLength={20}
        />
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
          placeholder="Password (at least 8 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
        />
        <AuthSubmit busy={busy}>Create account</AuthSubmit>
      </form>
    </AuthCard>
  );
}
