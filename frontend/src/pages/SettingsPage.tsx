import { useRef, useState } from 'react';
import axios from 'axios';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { Spinner } from '../components/ui';
import type { SafeUser } from '../types';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface Presigned {
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
}

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const newAvatarRef = useRef<File | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  if (!user) return null;

  const isGuest = !user.email || user.email.includes('@happyhub.');

  const pickAvatar = (f: File | null | undefined) => {
    if (!f) return;
    if (!IMAGE_TYPES.includes(f.type)) {
      toast('Avatar must be a JPEG, PNG, or WebP image.', 'error');
      return;
    }
    newAvatarRef.current = f;
    setAvatarPreview(URL.createObjectURL(f));
  };

  const save = async () => {
    if (saving) return;

    if (newPassword) {
      if (newPassword.length < 6) {
        toast('ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ ខ្ទង់ (Password must be at least 6 characters).', 'error');
        return;
      }
      if (newPassword !== confirmPassword) {
        toast('ពាក្យសម្ងាត់ទាំងពីរមិនដូចគ្នាទេ (Passwords do not match).', 'error');
        return;
      }
    }

    setSaving(true);
    try {
      let avatarUrl: string | undefined = undefined;
      if (newAvatarRef.current) {
        setAvatarBusy(true);
        const { data } = await api.post<Presigned>('/upload/presigned-url', {
          kind: 'avatar',
          fileName: newAvatarRef.current.name,
          fileType: newAvatarRef.current.type,
          fileSize: newAvatarRef.current.size,
        });
        await axios.put(data.uploadUrl, newAvatarRef.current, {
          headers: { 'Content-Type': newAvatarRef.current.type },
        });
        avatarUrl = data.publicUrl;
        newAvatarRef.current = null;
        setAvatarBusy(false);
      }

      const payload: Record<string, string> = {};
      if (name.trim() && name.trim() !== user.name) payload.name = name.trim();
      if (username.trim() && username.trim().toLowerCase() !== user.username) {
        payload.username = username.trim();
      }
      if (email.trim() && email.trim().toLowerCase() !== (user.email || '').toLowerCase()) {
        payload.email = email.trim();
      }
      if (newPassword.trim()) {
        payload.password = newPassword.trim();
      }
      if (bio.trim() !== user.bio) payload.bio = bio.trim();
      if (avatarUrl) payload.avatarUrl = avatarUrl;

      if (Object.keys(payload).length === 0) {
        toast('Nothing to save.', 'info');
        setSaving(false);
        return;
      }

      const { data } = await api.put<{ user: SafeUser }>('/users/profile', payload);
      setUser(data.user);
      setNewPassword('');
      setConfirmPassword('');
      toast('បានរក្សាទុក និងកំណត់ Password ជោគជ័យ! 🔐', 'success');
    } catch (err) {
      toast(errMessage(err, 'Could not save profile.'), 'error');
    } finally {
      setSaving(false);
      setAvatarBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28 md:pb-10">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">ការកំណត់គណនី (Settings)</h1>

      {/* Guest Account Notice */}
      {isGuest && (
        <div className="mt-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 shadow-sm flex items-start gap-3">
          <span className="text-2xl mt-0.5">⚡</span>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-amber-400">
              អ្នកកំពុងប្រើប្រាស់ «គណនីចូលរហ័ស 1-Click»
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-amber-200">ឈ្មោះអ្នកប្រើ (Username):</span>
              <span className="font-mono bg-black/40 border border-amber-500/40 px-2 py-0.5 rounded-lg text-white font-bold text-sm">
                @{user.username}
              </span>
            </div>
            <p className="text-xs text-amber-200/80 mt-2 leading-relaxed">
              💡 ដើម្បីកុំឱ្យបាត់បង់គណនី និង VIP ពេលដូរទូរស័ព្ទ ឬ Logout សូមបញ្ចូល <strong>Gmail ពិតប្រាកដ</strong> និង <strong>កំណត់ Password</strong> ផ្ទាល់ខ្លួនរបស់អ្នកនៅក្នុងផ្នែកសុវត្ថិភាពខាងក្រោម។
            </p>
          </div>
        </div>
      )}

      {/* Profile Info Section */}
      <div className="mt-6 space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900 shadow-sm">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
          <span>👤</span> ព័ត៌មានគណនី (Profile Information)
        </h2>

        <div className="flex items-center gap-4">
          <Avatar
            name={user.name || user.username}
            url={avatarPreview ?? user.avatarUrl}
            size={72}
          />
          <div>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={avatarBusy}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Change avatar
            </button>
            <p className="mt-1.5 text-xs text-zinc-400 dark:text-zinc-500">JPEG, PNG, or WebP.</p>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                pickAvatar(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            ឈ្មោះបង្ហាញ (Display Name)
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 50))}
            maxLength={50}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            ឈ្មោះអ្នកប្រើ (Username)
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.slice(0, 20))}
            maxLength={20}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
          <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
            Letters, numbers, and underscores only (3–20 characters).
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            អំពីអ្នក (Bio)
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value.slice(0, 300))}
            rows={2}
            maxLength={300}
            placeholder="Tell viewers about yourself"
            className="w-full resize-y rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
          <p className="mt-1 text-right text-xs text-zinc-400 dark:text-zinc-500">
            {bio.length}/300
          </p>
        </div>
      </div>

      {/* Account Security & Password Section */}
      <div className="mt-6 space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900 shadow-sm">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
          <span>🔐</span> សុវត្ថិភាព និងការកំណត់ Password (Security & Password)
        </h2>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            អ៊ីមែល / Gmail (Email Address)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ឧ. yourname@gmail.com"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
          <p className="mt-1 text-xs text-zinc-500">
            {isGuest ? (
              <span className="text-amber-400 font-semibold">⚠️ សូមវាយបញ្ចូល Gmail ពិតប្រាកដរបស់អ្នក ដើម្បីងាយស្រួល Reset Password ពេលភ្លេច។</span>
            ) : (
              'ប្រើសម្រាប់ Login និងទទួលដំណឹង ឬ Reset password ពេលភ្លេច'
            )}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 pt-1">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
              {isGuest ? 'បង្កើតពាក្យសម្ងាត់ផ្ទាល់ខ្លួន (Set Password)' : 'ពាក្យសម្ងាត់ថ្មី (New Password)'}
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="យ៉ាងតិច ៦ ខ្ទង់..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
              បញ្ជាក់ពាក្យសម្ងាត់ (Confirm Password)
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="វាយពាក្យសម្ងាត់ម្ដងទៀត..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
            />
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving || avatarBusy}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-500 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/20 transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {(saving || avatarBusy) && <Spinner className="h-4 w-4" />}
          រក្សាទុកការកែប្រែ (Save Changes)
        </button>
      </div>
    </div>
  );
}
