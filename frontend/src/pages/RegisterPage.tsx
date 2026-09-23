import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCard, AuthInput, AuthPasswordInput, AuthSubmit, Divider, GoogleButton, SocialButton } from '../components/AuthCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errMessage } from '../services/api';

export function RegisterPage() {
  const { register, quickLogin } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);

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

  const handleQuickLogin = async () => {
    setQuickBusy(true);
    try {
      await quickLogin();
      toast('Welcome to HappyHub! ⚡ បង្កើតគណនីជោគជ័យ', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Quick sign up failed'), 'error');
    } finally {
      setQuickBusy(false);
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
      {/* 1-Click Fast Instant Registration */}
      <div className="mx-auto max-w-[560px] mb-5">
        <button
          type="button"
          onClick={handleQuickLogin}
          disabled={quickBusy}
          className="w-full py-3 px-4 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.98] transition shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2"
        >
          <span>⚡</span>
          <span>{quickBusy ? 'កំពុងបង្កើតគណនី...' : 'ចុះឈ្មោះរហ័ស 1-Click (មិនបាច់ផ្ទៀងផ្ទាត់)'}</span>
        </button>
      </div>

      <div className="mx-auto max-w-[560px] mb-5">
        <Divider label="ឬ បង្កើតដោយបំពេញព័ត៌មាន" />
      </div>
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
