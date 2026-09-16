import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCard, AuthInput, AuthPasswordInput, AuthSubmit, Divider, GoogleButton, SocialButton } from '../components/AuthCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errMessage } from '../services/api';

export function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast('Passwords do not match', 'error');
      return;
    }

    setBusy(true);
    try {
      const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      await register({
        email,
        password,
        name: fullName,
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
      mode="register"
      title="Create Account"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="mx-auto max-w-[560px] space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <AuthInput
            icon="user"
            placeholder="First Name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            maxLength={25}
          />
          <AuthInput
            placeholder="Last Name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            maxLength={25}
          />
        </div>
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
          minLength={8}
          autoComplete="new-password"
        />
        <AuthPasswordInput
          placeholder="Confirm Password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
        />
        <AuthSubmit busy={busy}>Create Account</AuthSubmit>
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
