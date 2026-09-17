import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { api, errMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { EmptyState, Spinner } from '../components/ui';
import type { Video, Visibility } from '../types';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VISIBILITIES: Visibility[] = ['PUBLIC', 'UNLISTED', 'PRIVATE'];

interface Presigned {
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
}

export function VideoEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [video, setVideo] = useState<Video | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('PUBLIC');
  const [thumbPreview, setThumbPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const newThumbRef = useRef<File | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<Video>(`/videos/${id}`)
      .then((res) => {
        if (cancelled) return;
        const v = res.data;
        setVideo(v);
        setTitle(v.title);
        setDescription(v.description);
        setTagsInput(v.tags.map((t) => `#${t}`).join(' '));
        setVisibility(v.visibility);
        setThumbPreview(v.thumbnailUrl);
      })
      .catch((err) => {
        if (!cancelled) setError(errMessage(err, 'Failed to load video.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const pickThumbnail = (f: File | null | undefined) => {
    if (!f) return;
    if (!IMAGE_TYPES.includes(f.type)) {
      toast('Thumbnail must be a JPEG, PNG, or WebP image.', 'error');
      return;
    }
    newThumbRef.current = f;
    setThumbPreview(URL.createObjectURL(f));
  };

  const save = async () => {
    if (!video || saving) return;
    if (!title.trim()) {
      toast('Title is required.', 'error');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let thumbnailUrl: string | null | undefined = undefined;
      if (newThumbRef.current) {
        setProgress(0);
        const { data } = await api.post<Presigned>('/upload/presigned-url', {
          kind: 'thumbnail',
          fileName: newThumbRef.current.name,
          fileType: newThumbRef.current.type,
          fileSize: newThumbRef.current.size,
        });
        await axios.put(data.uploadUrl, newThumbRef.current, {
          headers: { 'Content-Type': newThumbRef.current.type },
          onUploadProgress: (e) => {
            if (e.total) setProgress(Math.round((e.loaded / e.total) * 100));
          },
        });
        thumbnailUrl = data.publicUrl;
        setProgress(null);
      }

      const tags = tagsInput
        .split(/[,#\s]+/)
        .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
        .filter(Boolean)
        .slice(0, 10);

      await api.put(`/videos/${video.id}`, {
        title: title.trim(),
        description: description.trim(),
        tags,
        visibility,
        thumbnailUrl,
      });
      toast('Video updated.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setProgress(null);
      setError(errMessage(err, 'Could not save changes.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (error || !video) {
    return (
      <EmptyState
        title="Could not load video"
        message={error ?? 'Please try again.'}
        action={
          <Link
            to="/dashboard"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Back to dashboard
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28 md:pb-10">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Edit video</h1>

      <div className="mt-6 space-y-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Preview
          </label>
          <video src={video.videoUrl} controls muted playsInline className="max-h-56 w-full rounded-lg bg-black" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Title <span className="text-red-500">*</span>
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 100))}
            maxLength={100}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, 5000))}
            rows={4}
            maxLength={5000}
            className="w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Tags
          </label>
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="#technology #coding"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
              Visibility
            </label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as Visibility)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 outline-none focus:border-brand-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {VISIBILITIES.map((v) => (
                <option key={v} value={v}>
                  {v.charAt(0) + v.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
              Thumbnail
            </label>
            <div
              onClick={() => thumbInputRef.current?.click()}
              className="flex h-20 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-zinc-50 text-xs text-zinc-500 hover:border-brand-400 dark:border-zinc-700 dark:bg-zinc-800"
            >
              {thumbPreview ? (
                <img src={thumbPreview} alt="Thumbnail" className="h-full w-full object-cover" />
              ) : (
                'Click to choose an image'
              )}
            </div>
            <input
              ref={thumbInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                pickThumbnail(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {progress !== null && (
          <div>
            <div className="mb-1 flex justify-between text-xs text-zinc-500">
              <span>Uploading thumbnail…</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
              <div
                className="h-full rounded-full bg-brand-600 transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Spinner className="h-4 w-4" />}
            Save changes
          </button>
          <Link
            to="/dashboard"
            className="rounded-lg px-4 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </Link>
        </div>
      </div>
    </div>
  );
}
