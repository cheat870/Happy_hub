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
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const newAvatarRef = useRef<File | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  if (!user) return null;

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
      if (bio.trim() !== user.bio) payload.bio = bio.trim();
      if (avatarUrl) payload.avatarUrl = avatarUrl;

      if (Object.keys(payload).length === 0) {
        toast('Nothing to save.', 'info');
        setSaving(false);
        return;
      }

      const { data } = await api.put<{ user: SafeUser }>('/users/profile', payload);
      setUser(data.user);
      toast('Profile updated.', 'success');
    } catch (err) {
      toast(errMessage(err, 'Could not save profile.'), 'error');
    } finally {
      setSaving(false);
      setAvatarBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28 md:pb-10">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Settings</h1>

      <div className="mt-6 space-y-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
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
            Display name
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 50))}
            maxLength={50}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Username
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.slice(0, 20))}
            maxLength={20}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
          <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
            Letters, numbers, and underscores only (3–20 characters).
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Bio
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value.slice(0, 300))}
            rows={3}
            maxLength={300}
            placeholder="Tell viewers about yourself"
            className="w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
          <p className="mt-1 text-right text-xs text-zinc-400 dark:text-zinc-500">
            {bio.length}/300
          </p>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={save}
            disabled={saving || avatarBusy}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {(saving || avatarBusy) && <Spinner className="h-4 w-4" />}
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}
