import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { env } from '../config/env';

const PH_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface PhVideoRaw {
  duration?: string;
  views?: number;
  video_id?: string;
  rating?: number;
  ratings?: number;
  title?: string;
  url?: string;
  default_thumb?: string;
  thumb?: string;
  publish_date?: string;
  tags?: Array<{ tag_name: string }>;
  categories?: Array<{ category: string }>;
}

function formatPhVideo(v: PhVideoRaw) {
  const id = v.video_id || '';
  const rawThumb = v.default_thumb || v.thumb || '';
  const baseUrl = env.BACKEND_URL.replace(/\/$/, '');
  const thumbnailUrl = rawThumb
    ? `${baseUrl.replace(/\/$/, '')}/api/pornhub/proxy-thumb?url=${encodeURIComponent(rawThumb)}`
    : '';

  return {
    id,
    title: v.title || 'Untitled',
    duration: v.duration || '',
    views: v.views || 0,
    rating: typeof v.rating === 'number' ? Math.round(v.rating * 10) / 10 : 0,
    ratingsCount: v.ratings || 0,
    thumbnailUrl,
    url: v.url || `https://www.pornhub.com/view_video.php?viewkey=${id}`,
    embedUrl: `https://www.pornhub.com/embed/${id}`,
    publishDate: v.publish_date || '',
    tags: (v.tags || []).map((t) => t.tag_name).filter(Boolean),
    categories: (v.categories || []).map((c) => c.category).filter(Boolean),
    platform: 'pornhub',
  };
}

export const searchPornhub = asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? '').trim() || 'trending';
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  const ordering = String(req.query.ordering ?? 'mostviewed').trim();
  const period = String(req.query.period ?? 'weekly').trim();

  const BATCH_SIZE = 4; // Fetch 4 subpages in parallel = ~120+ unique videos per page
  const startSubPage = (page - 1) * BATCH_SIZE + 1;
  const subPages = Array.from({ length: BATCH_SIZE }, (_, i) => startSubPage + i);

  const fetchSubPage = async (p: number): Promise<PhVideoRaw[]> => {
    try {
      const url = `https://www.pornhub.com/webmasters/search?search=${encodeURIComponent(
        q
      )}&page=${p}&ordering=${ordering}&period=${period}&thumbsize=large_hd8`;
      const phRes = await fetch(url, {
        headers: { 'User-Agent': PH_USER_AGENT },
      });
      if (!phRes.ok) return [];
      const data: any = await phRes.json();
      return (data?.videos || []) as PhVideoRaw[];
    } catch {
      return [];
    }
  };

  try {
    const rawBatches = await Promise.all(subPages.map((p) => fetchSubPage(p)));
    const combined = rawBatches.flat();

    // Deduplicate by video_id
    const seen = new Set<string>();
    const unique: PhVideoRaw[] = [];
    for (const v of combined) {
      const id = v.video_id || '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      unique.push(v);
    }

    const videos = unique.map(formatPhVideo);
    const lastBatch = rawBatches[rawBatches.length - 1];

    res.json({
      success: true,
      query: q,
      page,
      ordering,
      videos,
      hasMore: Boolean(lastBatch && lastBatch.length > 0),
    });
  } catch (err: any) {
    console.error('[Pornhub API Error]', err);
    res.status(500).json({
      error: 'Failed to query Pornhub API',
      videos: [],
    });
  }
});

export const getVideoById = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id ?? '').trim();
  if (!id) {
    return res.status(400).json({ error: 'Video ID is required' });
  }

  const url = `https://www.pornhub.com/webmasters/video_by_id?id=${encodeURIComponent(
    id
  )}&thumbsize=large_hd8`;

  try {
    const phRes = await fetch(url, {
      headers: { 'User-Agent': PH_USER_AGENT },
    });

    if (!phRes.ok) {
      return res.status(phRes.status).json({
        error: `Pornhub API responded with status ${phRes.status}`,
      });
    }

    const data: any = await phRes.json();
    const rawVideo: PhVideoRaw = data?.video;

    if (!rawVideo || !rawVideo.video_id) {
      return res.status(404).json({ error: 'Pornhub video not found' });
    }

    res.json({
      success: true,
      video: formatPhVideo(rawVideo),
    });
  } catch (err: any) {
    console.error('[Pornhub Video By ID Error]', err);
    res.status(500).json({
      error: 'Failed to fetch Pornhub video details',
    });
  }
});

export const getCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = [
    { id: 'trending', label: 'Trending 🔥', query: 'trending' },
    { id: 'japanese', label: 'Japanese 🇯🇵', query: 'japanese' },
    { id: 'asian', label: 'Asian 🌸', query: 'asian' },
    { id: 'amateur', label: 'Amateur 🎥', query: 'amateur' },
    { id: 'verified', label: 'Verified Amateurs 🌟', query: 'verified amateurs' },
    { id: 'cosplay', label: 'Cosplay 🎭', query: 'cosplay' },
    { id: 'blowjob', label: 'Blowjob 💋', query: 'blowjob' },
    { id: 'milf', label: 'MILF 👠', query: 'milf' },
    { id: 'hentai', label: 'Anime / Hentai 🎨', query: 'hentai' },
    { id: 'romantic', label: 'Romantic 💕', query: 'romantic' },
    { id: 'college', label: 'College 🎓', query: 'college' },
    { id: 'pov', label: 'POV 👀', query: 'pov' },
    { id: 'vr', label: 'VR 360 🥽', query: 'vr' },
  ];

  res.json({ success: true, categories });
});

export const proxyThumbnail = asyncHandler(async (req: Request, res: Response) => {
  const imageUrl = String(req.query.url ?? '').trim();
  if (!imageUrl || (!imageUrl.startsWith('https://') && !imageUrl.startsWith('http://'))) {
    return res.status(400).send('Invalid or missing image URL');
  }

  try {
    const phRes = await fetch(imageUrl, {
      headers: {
        'User-Agent': PH_USER_AGENT,
        'Referer': 'https://www.pornhub.com/',
      },
    });

    if (!phRes.ok) {
      return res.status(phRes.status).send(`Failed upstream image fetch: ${phRes.status}`);
    }

    const contentType = phRes.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400, immutable');

    const buffer = Buffer.from(await phRes.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    console.error('[Pornhub Thumb Proxy Error]', err);
    return res.status(500).send('Proxy error');
  }
});
