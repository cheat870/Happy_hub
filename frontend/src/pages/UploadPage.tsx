import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Spinner } from '../components/ui';
import { formatBytes } from '../utils/format';
import type { Video } from '../types';

const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Phase = 'select' | 'details' | 'uploading' | 'done';

interface Presigned {
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
}

function fileError(file: File): string | null {
  if (!VIDEO_TYPES.includes(file.type)) {
    return 'Unsupported format. Please choose an MP4, WebM, or MOV file.';
  }
  return null;
}

export function UploadPage() {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>('select');
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isTelegramAuto, setIsTelegramAuto] = useState(false);
  const [autoStarting, setAutoStarting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const autoInputTriggered = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTitle = params.get('title');
    const urlTags = params.get('tags');
    const urlDesc = params.get('desc') || params.get('description');
    const urlAuto = params.get('auto') === 'true';

    if (urlTitle) setTitle(urlTitle);
    if (urlTags) setTagsInput(urlTags);
    if (urlDesc) setDescription(urlDesc);
    if (urlAuto) {
      setIsTelegramAuto(true);
      if (!autoInputTriggered.current) {
        autoInputTriggered.current = true;
        const timer = setTimeout(() => {
          inputRef.current?.click();
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-lg py-24 px-4 text-center">
        <Spinner className="mx-auto mb-4 h-8 w-8 text-brand-500" />
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">កំពុងផ្ទៀងផ្ទាត់ Admin Access...</h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">សូមរង់ចាំបន្តិច ប្រព័ន្ធកំពុងរៀបចំទិន្នន័យ Auto-Upload</p>
      </div>
    );
  }

  if (user?.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-lg py-20 px-4 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-3xl flex items-center justify-center mx-auto mb-4">
          🔒
        </div>
        <h2 className="text-xl font-bold text-zinc-900 dark:text-white">Admin Only Feature</h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          មានតែ Admin ប៉ុណ្ណោះដែលអាច Upload វីដេអូទៅកាន់ HappyHub បាន។ (Only Administrators are allowed to upload videos).
        </p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          ត្រឡប់ទៅកាន់ទំព័រដើម (Back to Home)
        </Link>
      </div>
    );
  }

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (thumbnailPreview) URL.revokeObjectURL(thumbnailPreview);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const pickFile = useCallback(
    (f: File | null | undefined) => {
      setError(null);
      if (!f) return;
      const err = fileError(f);
      if (err) {
        setError(err);
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(f);
      setTitle((t) => t || f.name.replace(/\.[^.]+$/, '').slice(0, 100));
      setPreviewUrl(URL.createObjectURL(f));
      setProgress(0);
      setPhase('details');
    },
    [previewUrl]
  );

  const pickThumbnail = useCallback(
    (f: File | null | undefined) => {
      setError(null);
      if (!f) return;
      if (!IMAGE_TYPES.includes(f.type)) {
        setError('Thumbnail must be a JPEG, PNG, or WebP image.');
        return;
      }
      if (thumbnailPreview) URL.revokeObjectURL(thumbnailPreview);
      setThumbnailFile(f);
      setThumbnailPreview(URL.createObjectURL(f));
    },
    [thumbnailPreview]
  );

  const getPresigned = async (kind: 'video' | 'thumbnail', f: File): Promise<Presigned> => {
    const { data } = await api.post<Presigned>('/upload/presigned-url', {
      kind,
      fileName: f.name,
      fileType: f.type,
      fileSize: f.size,
    });
    return data;
  };

  const putToR2 = async (uploadUrl: string, f: File, onProgress: (pct: number) => void) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    await axios.put(uploadUrl, f, {
      headers: { 'Content-Type': f.type },
      onUploadProgress: (e) => {
        if (e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        else onProgress(0);
      },
      signal: controller.signal,
    });
  };

  const post = async () => {
    if (!file || !previewUrl) return;
    setError(null);
    setSubmitting(true);
    setPhase('uploading');
    try {
      setStatusText('Preparing upload…');
      setProgress(0);
      const video = await getPresigned('video', file);

      setStatusText('Uploading video…');
      await putToR2(video.uploadUrl, file, (pct) => setProgress(pct));

      let thumbnailUrl: string | undefined;
      if (thumbnailFile) {
        setStatusText('Uploading thumbnail…');
        const thumb = await getPresigned('thumbnail', thumbnailFile);
        await putToR2(thumb.uploadUrl, thumbnailFile, () => undefined);
        thumbnailUrl = thumb.publicUrl;
      }

      setStatusText('Publishing…');
      const tags = tagsInput
        .split(/[,#\s]+/)
        .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
        .filter(Boolean)
        .slice(0, 10);

      const { data } = await api.post<Video>('/upload/complete', {
        storageKey: video.storageKey,
        title: title.trim(),
        description: description.trim(),
        tags,
        thumbnailUrl,
        duration: duration > 0 ? Math.round(duration) : undefined,
        fileSize: file.size,
      });

      setPhase('done');
      toast('Video published!', 'success');
      navigate(`/watch/${data.id}`, { replace: true });
    } catch (err) {
      if (abortRef.current?.signal.aborted) {
        setError('Upload cancelled.');
      } else {
        setError(errMessage(err, 'Upload failed. Please try again.'));
      }
      setPhase('details');
    } finally {
      setSubmitting(false);
      abortRef.current = null;
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (thumbnailPreview) URL.revokeObjectURL(thumbnailPreview);
    setFile(null);
    setPreviewUrl(null);
    setThumbnailFile(null);
    setThumbnailPreview(null);
    setTitle('');
    setDescription('');
    setTagsInput('');
    setDuration(0);
    setProgress(0);
    setStatusText('');
    setError(null);
    setPhase('select');
  };

  useEffect(() => {
    if (isTelegramAuto && file && previewUrl && phase === 'details' && !submitting && !autoStarting) {
      setAutoStarting(true);
      const timer = setTimeout(() => {
        post();
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [isTelegramAuto, file, previewUrl, phase, submitting, autoStarting]);

  if (!user) return null;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-28 md:pb-10">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Upload video</h1>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Upload a video directly to our storage. MP4, WebM, or MOV.
      </p>

      {isTelegramAuto && (
        <div className="mt-4 mb-2 flex items-center gap-3 rounded-2xl border border-brand-500/30 bg-brand-500/10 p-4 text-brand-600 dark:text-brand-400">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-xl font-bold">
            ⚡
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              របៀប Telegram Auto-Upload សកម្ម (Admin Verified)
            </h3>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              ចំណងជើង និង Tags ត្រូវបានភ្ជាប់ពី Telegram រួចជាស្រេច។ ពេលជ្រើសរើស File វីដេអូរួច ប្រព័ន្ធនឹង Auto-Upload ឡើង R2 ភ្លាមៗ!
            </p>
          </div>
        </div>
      )}

      {phase === 'select' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
          className={`mt-6 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
            dragging
              ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/40'
              : 'border-zinc-300 bg-white hover:border-brand-400 dark:border-zinc-700 dark:bg-zinc-900'
          }`}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-12 w-12 text-brand-600 dark:text-brand-400">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
          </svg>
          <p className="mt-4 text-lg font-semibold text-zinc-800 dark:text-zinc-100">
            Drag and drop a video
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">or</p>
          <span className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            Choose video
          </span>
          <p className="mt-4 text-xs text-zinc-400 dark:text-zinc-500">MP4, WebM, or MOV</p>
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            className="hidden"
            onChange={(e) => {
              pickFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {(phase === 'details' || phase === 'uploading') && file && previewUrl && (
        <div className="mt-6 space-y-6">
          <div className="overflow-hidden rounded-xl bg-black">
            <video
              src={previewUrl}
              controls
              muted
              playsInline
              className="max-h-72 w-full"
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            />
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-zinc-800 dark:text-zinc-100">{file.name}</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {formatBytes(file.size)}
                  {duration > 0 && ` · ${Math.round(duration)}s`}
                </p>
              </div>
              {phase === 'details' && (
                <button
                  type="button"
                  onClick={reset}
                  className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Change
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 100))}
                maxLength={100}
                disabled={phase === 'uploading'}
                placeholder="My First Video"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 2000))}
                rows={3}
                maxLength={2000}
                disabled={phase === 'uploading'}
                placeholder="This is my first video."
                className="w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Tags
              </label>
              <input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                disabled={phase === 'uploading'}
                placeholder="#technology #coding #tutorial"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
                Separate with spaces or commas.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Thumbnail <span className="text-xs font-normal text-zinc-400">(optional)</span>
              </label>
              <div className="flex items-center gap-4">
                <div
                  onClick={() => phase === 'details' && thumbInputRef.current?.click()}
                  className={`flex h-20 w-36 items-center justify-center overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 ${
                    phase === 'details' ? 'cursor-pointer hover:border-brand-400' : ''
                  }`}
                >
                  {thumbnailPreview ? (
                    <img src={thumbnailPreview} alt="Thumbnail" className="h-full w-full object-cover" />
                  ) : (
                    'JPEG, PNG, WebP'
                  )}
                </div>
                {thumbnailPreview && phase === 'details' && (
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(thumbnailPreview);
                      setThumbnailFile(null);
                      setThumbnailPreview(null);
                    }}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Remove
                  </button>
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

          {error && (
            <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </p>
          )}

          {phase === 'uploading' ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium text-zinc-700 dark:text-zinc-200">
                  <Spinner className="h-4 w-4" />
                  {statusText}
                </span>
                <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{progress}%</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                <div
                  className="h-full rounded-full bg-brand-600 transition-[width] duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="mt-4 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel upload
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={post}
                disabled={submitting || !title.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? <Spinner className="h-4 w-4" /> : null}
                Post Video
              </button>
              <Link
                to="/"
                className="rounded-lg px-4 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
