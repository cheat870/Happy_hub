import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Spinner } from '../components/ui';
import { formatBytes } from '../utils/format';
import type { Video } from '../types';

const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska', 'video/x-m4v'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function resolveVideoMimeType(file: File): string {
  if (VIDEO_TYPES.includes(file.type)) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  return 'video/mp4';
}

type Phase = 'select' | 'details' | 'uploading' | 'done' | 'batch';

interface BatchItem {
  id: string;
  file: File;
  title: string;
  status: 'pending' | 'uploading' | 'completed' | 'error';
  progress: number;
  error?: string;
  videoId?: string;
}

interface Presigned {
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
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
  const [telegramThumbUrl, setTelegramThumbUrl] = useState<string | null>(null);
  const [telegramMeta, setTelegramMeta] = useState<{ fileName?: string; size?: number; duration?: number } | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isTelegramAuto, setIsTelegramAuto] = useState(false);
  const [autoStarting, setAutoStarting] = useState(false);

  // Multi-video Batch Upload State
  const [batchFiles, setBatchFiles] = useState<BatchItem[]>([]);
  const [batchGlobalTags, setBatchGlobalTags] = useState('');
  const [batchGlobalDesc, setBatchGlobalDesc] = useState('');
  const [batchUploading, setBatchUploading] = useState(false);
  const [, setBatchCurrentIndex] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTitle = params.get('title');
    const urlTags = params.get('tags');
    const urlDesc = params.get('desc') || params.get('description');
    const urlAuto = params.get('auto') === 'true';
    const urlThumb = params.get('thumb');
    const urlSize = params.get('size');
    const urlDuration = params.get('duration');
    const urlFileName = params.get('fileName');

    if (urlTitle) setTitle(urlTitle);
    if (urlTags) setTagsInput(urlTags);
    if (urlDesc) setDescription(urlDesc);
    if (urlThumb) {
      setTelegramThumbUrl(urlThumb);
      setThumbnailPreview(urlThumb);
    }
    if (urlSize || urlDuration || urlFileName) {
      setTelegramMeta({
        size: urlSize ? Number(urlSize) : undefined,
        duration: urlDuration ? Number(urlDuration) : undefined,
        fileName: urlFileName || undefined,
      });
    }
    if (urlAuto || urlThumb) {
      setIsTelegramAuto(true);
    }
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (thumbnailPreview && thumbnailPreview.startsWith('blob:')) URL.revokeObjectURL(thumbnailPreview);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const pickFiles = useCallback(
    (fileList: FileList | File[] | null | undefined) => {
      setError(null);
      if (!fileList || fileList.length === 0) return;
      const validFiles: File[] = [];
      for (let i = 0; i < fileList.length; i++) {
        const f = fileList[i];
        if (VIDEO_TYPES.includes(f.type) || f.name.match(/\.(mp4|webm|mov|mkv|m4v)$/i)) {
          validFiles.push(f);
        }
      }
      if (validFiles.length === 0) {
        setError('Unsupported format. Please choose MP4, WebM, MOV, or MKV files.');
        return;
      }

      if (validFiles.length === 1 && batchFiles.length === 0) {
        const f = validFiles[0];
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setFile(f);
        setTitle((t) => t || f.name.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').slice(0, 100));
        setPreviewUrl(URL.createObjectURL(f));
        setProgress(0);
        setPhase('details');
      } else {
        const newItems: BatchItem[] = validFiles.map((f) => ({
          id: Math.random().toString(36).slice(2, 9),
          file: f,
          title: f.name.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').slice(0, 100),
          status: 'pending',
          progress: 0,
        }));
        setBatchFiles((prev) => [...prev, ...newItems]);
        setPhase('batch');
      }
    },
    [batchFiles.length, previewUrl]
  );

  const removeBatchItem = (id: string) => {
    if (batchUploading) return;
    setBatchFiles((prev) => {
      const remaining = prev.filter((it) => it.id !== id);
      if (remaining.length === 0) {
        setPhase('select');
      }
      return remaining;
    });
  };

  const updateBatchItemTitle = (id: string, newTitle: string) => {
    if (batchUploading) return;
    setBatchFiles((prev) =>
      prev.map((it) => (it.id === id ? { ...it, title: newTitle.slice(0, 100) } : it))
    );
  };

  const startBatchUpload = async () => {
    if (batchUploading || batchFiles.length === 0) return;
    setBatchUploading(true);
    setError(null);

    const tags = batchGlobalTags
      .split(/[,#\s]+/)
      .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
      .filter(Boolean)
      .slice(0, 10);

    let succeeded = 0;
    let failed = 0;

    for (let i = 0; i < batchFiles.length; i++) {
      const item = batchFiles[i];
      if (item.status === 'completed') continue;

      if (!item.file.size || item.file.size <= 0) {
        failed++;
        setBatchFiles((prev) =>
          prev.map((it, idx) =>
            idx === i
              ? {
                  ...it,
                  status: 'error',
                  error: 'File ទំហំ 0 Bytes (ឯកសារទទេ ឬមិនទាន់ Download ចប់ពេញលេញក្នុងកុំព្យូទ័រ)',
                }
              : it
          )
        );
        continue;
      }

      setBatchCurrentIndex(i);
      setBatchFiles((prev) =>
        prev.map((it, idx) => (idx === i ? { ...it, status: 'uploading', progress: 0, error: undefined } : it))
      );

      const contentType = resolveVideoMimeType(item.file);

      try {
        const { data: presigned } = await api.post<Presigned>('/upload/presigned-url', {
          kind: 'video',
          fileName: item.file.name,
          fileType: contentType,
          fileSize: item.file.size,
        });

        try {
          await axios.put(presigned.uploadUrl, item.file, {
            headers: { 'Content-Type': contentType },
            onUploadProgress: (e) => {
              if (e.total) {
                const pct = Math.round((e.loaded / e.total) * 100);
                setBatchFiles((prev) =>
                  prev.map((it, idx) => (idx === i ? { ...it, progress: pct } : it))
                );
              }
            },
          });
        } catch (r2Err) {
          if (axios.isAxiosError(r2Err) && !r2Err.response) {
            throw new Error(
              `មិនអាច Upload ទៅ Cloudflare R2 បាន (CORS Blocked លើ Domain ${window.location.origin}) — សូមបន្ថែម Domain នេះក្នុង Cloudflare R2 Bucket CORS Policy!`
            );
          }
          throw r2Err;
        }

        const { data: completeRes } = await api.post<{ video?: Video } & Video>('/upload/complete', {
          storageKey: presigned.storageKey,
          title: item.title.trim() || item.file.name.replace(/\.[^.]+$/, ''),
          description: batchGlobalDesc.trim(),
          tags,
          fileSize: item.file.size,
        });

        const createdId = completeRes.video?.id || completeRes.id;
        succeeded++;

        setBatchFiles((prev) =>
          prev.map((it, idx) =>
            idx === i ? { ...it, status: 'completed', progress: 100, videoId: createdId } : it
          )
        );
      } catch (err) {
        failed++;
        setBatchFiles((prev) =>
          prev.map((it, idx) =>
            idx === i ? { ...it, status: 'error', error: errMessage(err, 'Upload failed') } : it
          )
        );
      }
    }

    setBatchUploading(false);
    if (failed === 0 && succeeded > 0) {
      toast(`🎉 បាន Upload វីដេអូទាំង ${succeeded} ចប់សព្វគ្រប់!`, 'success');
    } else if (succeeded > 0 && failed > 0) {
      toast(`Upload ជោគជ័យ ${succeeded} វីដេអូ • បរាជ័យ ${failed} វីដេអូ (សូមមើលមូលហេតុខាងក្រោម)`, 'error');
    } else if (failed > 0) {
      toast(`Upload បរាជ័យ ${failed} វីដេអូ — សូមពិនិត្យមូលហេតុក្រោមវីដេអូនីមួយៗ`, 'error');
    }
  };

  const pickThumbnail = useCallback(
    (f: File | null | undefined) => {
      setError(null);
      if (!f) return;
      if (!IMAGE_TYPES.includes(f.type)) {
        setError('Thumbnail must be a JPEG, PNG, or WebP image.');
        return;
      }
      if (thumbnailPreview && thumbnailPreview.startsWith('blob:')) URL.revokeObjectURL(thumbnailPreview);
      setThumbnailFile(f);
      setThumbnailPreview(URL.createObjectURL(f));
    },
    [thumbnailPreview]
  );

  const getPresigned = async (kind: 'video' | 'thumbnail', f: File): Promise<Presigned> => {
    const contentType = kind === 'video' ? resolveVideoMimeType(f) : f.type;
    const { data } = await api.post<Presigned>('/upload/presigned-url', {
      kind,
      fileName: f.name,
      fileType: contentType,
      fileSize: f.size,
    });
    return data;
  };

  const putToR2 = async (uploadUrl: string, f: File, contentType: string, onProgress: (pct: number) => void) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await axios.put(uploadUrl, f, {
        headers: { 'Content-Type': contentType },
        onUploadProgress: (e) => {
          if (e.total) onProgress(Math.round((e.loaded / e.total) * 100));
          else onProgress(0);
        },
        signal: controller.signal,
      });
    } catch (r2Err) {
      if (axios.isAxiosError(r2Err) && !r2Err.response && !controller.signal.aborted) {
        throw new Error(
          `មិនអាច Upload ទៅ Cloudflare R2 បាន (CORS Blocked លើ Domain ${window.location.origin}) — សូមបន្ថែម Domain នេះក្នុង Cloudflare R2 CORS Policy!`
        );
      }
      throw r2Err;
    }
  };

  const post = async () => {
    if (!file || !previewUrl) return;
    if (!file.size || file.size <= 0) {
      setError('File ទំហំ 0 Bytes (ឯកសារទទេ ឬមិនទាន់ Download ចប់ពេញលេញ)');
      return;
    }
    setError(null);
    setSubmitting(true);
    setPhase('uploading');
    try {
      setStatusText('Preparing upload…');
      setProgress(0);
      const videoContentType = resolveVideoMimeType(file);
      const video = await getPresigned('video', file);

      setStatusText('Uploading video…');
      await putToR2(video.uploadUrl, file, videoContentType, (pct) => setProgress(pct));

      let thumbnailUrl: string | undefined = telegramThumbUrl || undefined;
      if (thumbnailFile) {
        setStatusText('Uploading thumbnail…');
        const thumb = await getPresigned('thumbnail', thumbnailFile);
        await putToR2(thumb.uploadUrl, thumbnailFile, thumbnailFile.type, () => undefined);
        thumbnailUrl = thumb.publicUrl;
      }

      setStatusText('Publishing…');
      const tags = tagsInput
        .split(/[,#\s]+/)
        .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
        .filter(Boolean)
        .slice(0, 10);

      const { data } = await api.post<{ video?: Video } & Video>('/upload/complete', {
        storageKey: video.storageKey,
        title: title.trim(),
        description: description.trim(),
        tags,
        thumbnailUrl,
        duration: duration > 0 ? Math.round(duration) : undefined,
        fileSize: file.size,
      });

      const createdId = data.video?.id || data.id;
      setPhase('done');
      toast('Video published!', 'success');
      navigate(`/watch/${createdId}`, { replace: true });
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
    if (thumbnailPreview && thumbnailPreview.startsWith('blob:')) URL.revokeObjectURL(thumbnailPreview);
    setFile(null);
    setPreviewUrl(null);
    setThumbnailFile(null);
    setThumbnailPreview(telegramThumbUrl);
    setTitle('');
    setDescription('');
    setTagsInput('');
    setDuration(0);
    setProgress(0);
    setStatusText('');
    setError(null);
    setBatchFiles([]);
    setBatchGlobalTags('');
    setBatchGlobalDesc('');
    setBatchUploading(false);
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

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-28 md:pb-10">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Upload video</h1>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Upload a video directly to our storage. MP4, WebM, or MOV.
      </p>

      {(isTelegramAuto || telegramThumbUrl) && (
        <div className="mt-4 mb-2 rounded-2xl border border-brand-500/30 bg-brand-500/10 p-4 text-brand-600 dark:text-brand-400 shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            {telegramThumbUrl ? (
              <div className="relative h-24 w-40 shrink-0 overflow-hidden rounded-xl border border-brand-500/30 bg-black shadow-md">
                <img
                  src={telegramThumbUrl}
                  alt={title || 'Telegram Thumbnail'}
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  Telegram
                </span>
              </div>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-500/20 text-xl font-bold">
                ⚡
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  ⚡ របៀប Telegram Auto-Upload សកម្ម (Admin Verified)
                </h3>
                {telegramThumbUrl && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500 border border-emerald-500/30">
                    🖼️ ទាញរូបភាពពី Telegram រួចរាល់
                  </span>
                )}
              </div>

              {(title || telegramMeta?.fileName || telegramMeta?.size) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                  {title && (
                    <span className="font-semibold truncate max-w-xs">🎬 {title}</span>
                  )}
                  {telegramMeta?.size ? (
                    <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium">
                      📦 {formatBytes(telegramMeta.size)}
                    </span>
                  ) : null}
                  {telegramMeta?.duration ? (
                    <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium">
                      ⏱️ {telegramMeta.duration}s
                    </span>
                  ) : null}
                </div>
              )}

              <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                {telegramThumbUrl
                  ? 'រូបភាព Thumbnail ចំណងជើង និង Tags ត្រូវបានទាញពី Telegram រួចជាស្រេច។ ពេលជ្រើសរើស File វីដេអូរួច ប្រព័ន្ធនឹង Auto-Upload ឡើង R2 ភ្លាមៗ!'
                  : 'ចំណងជើង និង Tags ត្រូវបានភ្ជាប់ពី Telegram រួចជាស្រេច។ ពេលជ្រើសរើស File វីដេអូរួច ប្រព័ន្ធនឹង Auto-Upload ឡើង R2 ភ្លាមៗ!'}
              </p>

              {phase === 'select' && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 px-3.5 py-2 text-xs font-bold text-white shadow transition active:scale-95"
                >
                  <span>📁</span>
                  <span>ជ្រើសរើស File វីដេអូនេះដើម្បី Upload ភ្លាមៗ</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Always keep video file input mounted so Add More works in both select and batch phases */}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="video/mp4,video/webm,video/quicktime,video/x-matroska,.mp4,.webm,.mov,.mkv,.m4v"
        className="hidden"
        onChange={(e) => {
          pickFiles(e.target.files);
          e.target.value = '';
        }}
      />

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
            pickFiles(e.dataTransfer.files);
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
            Drag and drop video(s) here
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">or</p>
          <span className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-pink-600 hover:from-brand-500 hover:to-pink-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-brand-500/20">
            <span>📁</span> Choose video(s) / ជ្រើសរើសវីដេអូ
          </span>
          <p className="mt-4 text-xs text-zinc-400 dark:text-zinc-500">
            គាំទ្រ Upload ច្រើនក្នុងពេលតែមួយ (Batch Multi-Upload) • MP4, WebM, MOV
          </p>
        </div>
      )}

      {/* Multi-video Batch Upload View */}
      {phase === 'batch' && (
        <div className="mt-6 space-y-6">
          {/* Header Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 shadow-sm">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">📦</span>
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  Batch Multi-Video Upload ({batchFiles.length} វីដេអូ)
                </h2>
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {batchFiles.filter((it) => it.status === 'completed').length} of {batchFiles.length} completed ·{' '}
                {formatBytes(batchFiles.reduce((acc, it) => acc + it.file.size, 0))} total
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={batchUploading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-50 transition"
              >
                <span>➕</span>
                <span>បន្ថែមវីដេអូ (Add More)</span>
              </button>
              <button
                type="button"
                onClick={reset}
                disabled={batchUploading}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10 disabled:opacity-50 transition"
              >
                Cancel All
              </button>
            </div>
          </div>

          {/* Global Batch Metadata Card */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 space-y-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              ការកំណត់រួម (Global Settings សម្រាប់វីដេអូទាំងអស់ក្នុង Batch)
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Tags រួម (Optional)
                </label>
                <input
                  value={batchGlobalTags}
                  onChange={(e) => setBatchGlobalTags(e.target.value)}
                  disabled={batchUploading}
                  placeholder="#khmer #viral #new"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Description រួម (Optional)
                </label>
                <input
                  value={batchGlobalDesc}
                  onChange={(e) => setBatchGlobalDesc(e.target.value)}
                  disabled={batchUploading}
                  placeholder="ការពិពណ៌នារួមសម្រាប់វីដេអូក្នុង Batch នេះ"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
                />
              </div>
            </div>
          </div>

          {/* Video Items List */}
          <div className="space-y-3">
            {batchFiles.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-500 font-bold text-sm">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        value={item.title}
                        onChange={(e) => updateBatchItemTitle(item.id, e.target.value)}
                        disabled={batchUploading || item.status === 'completed'}
                        placeholder="Video Title"
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-900 outline-none focus:border-brand-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className="truncate max-w-[200px]">{item.file.name}</span>
                        <span>•</span>
                        <span>{formatBytes(item.file.size)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'pending' && (
                      <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        ⏳ រង់ចាំ (Pending)
                      </span>
                    )}
                    {item.status === 'uploading' && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/10 px-2.5 py-1 text-[11px] font-bold text-brand-500 animate-pulse">
                        <Spinner className="h-3 w-3" />
                        {item.progress}%
                      </span>
                    )}
                    {item.status === 'completed' && (
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-500">
                          ✓ រួចរាល់
                        </span>
                        {item.videoId && (
                          <Link
                            to={`/watch/${item.videoId}`}
                            target="_blank"
                            className="rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2 py-1 text-[11px] font-semibold text-brand-500 hover:underline"
                          >
                            Watch ↗
                          </Link>
                        )}
                      </div>
                    )}
                    {item.status === 'error' && (
                      <span className="rounded-full bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-500">
                        ❌ បរាជ័យ
                      </span>
                    )}

                    {!batchUploading && item.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => removeBatchItem(item.id)}
                        className="p-1 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {item.status === 'uploading' && (
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-500 to-pink-500 transition-all duration-200"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}

                {item.status === 'error' && item.error && (
                  <p className="mt-2 rounded-lg bg-red-500/10 px-3 py-1.5 text-[11px] font-medium text-red-400 border border-red-500/20">
                    ⚠️ {item.error}
                  </p>
                )}

                {item.file.size === 0 && item.status === 'pending' && (
                  <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-400 border border-amber-500/20">
                    ⚠️ File នេះមានទំហំ 0 Bytes (សូមពិនិត្យថាឯកសារ Download ចប់ពេញលេញឬនៅ)
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Bottom Action Bar */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {batchFiles.filter((it) => it.status === 'completed').length === batchFiles.length ? (
                <span className="text-emerald-500 font-bold">🎉 បាន Upload វីដេអូទាំងអស់ចប់សព្វគ្រប់!</span>
              ) : (
                <span>វីដេអូនឹងត្រូវ Upload ផ្ទាល់ទៅកាន់ Cloudflare R2 ម្តងមួយៗដោយសុវត្ថិភាព។</span>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={startBatchUpload}
                disabled={
                  batchUploading ||
                  batchFiles.every((it) => it.status === 'completed') ||
                  batchFiles.length === 0
                }
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-pink-600 to-brand-600 hover:from-brand-500 hover:to-pink-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand-500/25 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {batchUploading ? <Spinner className="h-4 w-4" /> : <span>🚀</span>}
                <span>
                  {batchUploading
                    ? 'កំពុង Upload វីដេអូ...'
                    : `Upload All (${batchFiles.filter((it) => it.status !== 'completed').length} វីដេអូ)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Video Details / Uploading View */}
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
                      if (thumbnailPreview.startsWith('blob:')) URL.revokeObjectURL(thumbnailPreview);
                      setThumbnailFile(null);
                      setThumbnailPreview(null);
                      setTelegramThumbUrl(null);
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
