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
      title="ភ្លេចពាក្យសម្ងាត់ (Forgot Password)"
      subtitle="បញ្ចូលអ៊ីមែលដើម្បីទទួលតំណភ្ជាប់ Reset Password ឬទាក់ទង Admin"
      footer={
        <Link to="/login" className="text-pink-400 hover:text-pink-300 font-semibold text-sm transition">
          ← ត្រឡប់ទៅទំព័រចូលប្រើ (Back to Login)
        </Link>
      }
    >
      {/* Telegram Admin Recovery Box for 1-Click users */}
      <div className="mb-6 p-4 rounded-2xl bg-zinc-900/90 border border-amber-500/30 text-left space-y-2 shadow-lg">
        <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
          <span>⚡</span>
          <span>សម្រាប់គណនីចូលរហ័ស 1-Click (មិនមាន Gmail)៖</span>
        </div>
        <p className="text-xs text-zinc-300 leading-relaxed">
          ប្រសិនបើអ្នកប្រើ 1-Click ហើយភ្លេច Password ឬបាត់ Session លើទូរស័ព្ទ សូមផ្ញើ <strong>Username (@user_...)</strong> ឬ <strong>រូបវិក្កយបត្របង់ប្រាក់ VIP</strong> ទៅកាន់ Admin តាម Telegram ដើម្បីឱ្យ Admin Reset Password ជូនភ្លាមៗ!
        </p>
        <a
          href="https://t.me/cheat870"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-bold text-xs transition shadow-md shadow-sky-500/20 active:scale-[0.98]"
        >
          <span>💬</span>
          <span>ទាក់ទង Admin តាម Telegram (@cheat870)</span>
        </a>
      </div>

      <div className="relative flex py-2 items-center">
        <div className="flex-grow border-t border-zinc-700/60"></div>
        <span className="flex-shrink mx-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
          ឬ Reset តាម Gmail ផ្ទាល់ខ្លួន
        </span>
        <div className="flex-grow border-t border-zinc-700/60"></div>
      </div>

      {sent ? (
        <div className="mt-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm leading-relaxed">
          ✓ ប្រសិនបើអ៊ីមែលនេះមានក្នុងប្រព័ន្ធ តំណភ្ជាប់ផ្លាស់ប្តូរ Password ត្រូវបានផ្ញើជូនរួចរាល់ហើយ។ សូមពិនិត្យប្រអប់សំបុត្រ (Inbox / Spam)។
        </div>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          <AuthInput
            type="email"
            placeholder="បញ្ចូល Gmail របស់អ្នក"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          <AuthSubmit busy={busy}>ផ្ញើតំណភ្ជាប់ Reset Password</AuthSubmit>
        </form>
      )}
    </AuthCard>
  );
}
