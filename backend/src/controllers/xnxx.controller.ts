import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';

const XNXX_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface XnxxVideoRaw {
  id: string; // eid (e.g. ujlp7e or numeric)
  numericId?: string;
  title: string;
  duration?: string;
  views?: string;
  rating?: string;
  thumbnailUrl: string;
  previewVideoUrl?: string;
  url: string;
  embedUrl: string;
  platform: 'xnxx';
}

function parseXnxxHtml(html: string, baseUrl: string): XnxxVideoRaw[] {
  const videos: XnxxVideoRaw[] = [];
  const videoRegex =
    /<div\s+id="video_([^"]+)"[^>]*data-id="([^"]+)"(?:[^>]*data-eid="([^"]+)")?[\s\S]*?(?=<div\s+id="video_|$)/g;

  let match;
  while ((match = videoRegex.exec(html)) !== null) {
    const block = match[0];
    const eid = match[3] || match[1];
    const numericId = match[2];

    // Title & link
    const titleMatch = block.match(/<a\s+href="\/video-([^"]+)"\s+title="([^"]+)"/);
    const linkPath = titleMatch ? titleMatch[1] : '';
    const title = titleMatch ? titleMatch[2].trim() : 'Untitled Video';

    // Thumbnail
    const thumbMatch = block.match(/data-src="([^"]+)"/) || block.match(/src="([^"]+)"/);
    const rawThumb = thumbMatch ? thumbMatch[1] : '';
    const thumbnailUrl = rawThumb
      ? `${baseUrl.replace(/\/$/, '')}/api/xnxx/proxy-thumb?url=${encodeURIComponent(rawThumb)}`
      : '';

    // Direct preview MP4 (pvv)
    const pvvMatch = block.match(/data-pvv="([^"]+)"/);
    const previewVideoUrl = pvvMatch ? pvvMatch[1] : undefined;

    // Duration
    const durationMatch =
      block.match(/<span\s+class="duration">([^<]+)<\/span>/i) ||
      block.match(/(\d+\s*min|\d+:\d+)/i);
    const duration = durationMatch ? durationMatch[1].trim() : '';

    // Views
    const viewsMatch = block.match(/<span\s+class="right">([\s\S]*?)<\/span>/i);
    let views = '';
    if (viewsMatch) {
      views = viewsMatch[1].replace(/<[^>]+>/g, '').trim();
    }

    const videoId = eid || numericId;
    if (!videoId) continue;

    videos.push({
      id: videoId,
      numericId,
      title,
      duration,
      views,
      thumbnailUrl,
      previewVideoUrl,
      url: linkPath ? `https://www.xnxx.com/video-${linkPath}` : `https://www.xnxx.com/video-${videoId}`,
      embedUrl: `https://www.xnxx.com/embedframe/${videoId}`,
      platform: 'xnxx',
    });
  }

  return videos;
}

export const searchXnxx = asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? '').trim() || 'trending';
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  const baseUrl = process.env.BACKEND_URL || 'https://happy-hub-1tzq.onrender.com';

  // XNXX search pagination is 0-indexed: /search/{query}/{page - 1}
  const pageIndex = page - 1;
  const searchUrl = `https://www.xnxx.com/search/${encodeURIComponent(q)}/${pageIndex}`;

  try {
    const upstreamRes = await fetch(searchUrl, {
      headers: {
        'User-Agent': XNXX_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).json({
        error: `XNXX upstream responded with status ${upstreamRes.status}`,
        videos: [],
      });
    }

    const html = await upstreamRes.text();
    const videos = parseXnxxHtml(html, baseUrl);

    // Deduplicate by id
    const seen = new Set<string>();
    const unique: XnxxVideoRaw[] = [];
    for (const v of videos) {
      if (seen.has(v.id)) continue;
      seen.add(v.id);
      unique.push(v);
    }

    res.json({
      success: true,
      query: q,
      page,
      videos: unique,
      hasMore: unique.length >= 20,
    });
  } catch (err: any) {
    console.error('[XNXX Search Error]', err);
    res.status(500).json({
      error: 'Failed to query XNXX videos',
      videos: [],
    });
  }
});

export const getVideoById = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id ?? '').trim();
  if (!id) {
    return res.status(400).json({ error: 'Video ID is required' });
  }

  const baseUrl = process.env.BACKEND_URL || 'https://happy-hub-1tzq.onrender.com';
  const embedUrl = `https://www.xnxx.com/embedframe/${encodeURIComponent(id)}`;

  try {
    const upstreamRes = await fetch(embedUrl, {
      headers: {
        'User-Agent': XNXX_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).json({
        error: `XNXX embed responded with status ${upstreamRes.status}`,
      });
    }

    const html = await upstreamRes.text();

    const titleMatch =
      html.match(/html5player\.setVideoTitle\('([^']+)'\)/) ||
      html.match(/<title>([^<]+)<\/title>/);
    const title = titleMatch ? titleMatch[1].replace(/\\'/g, "'").trim() : 'XNXX Video';

    const thumb169Match = html.match(/html5player\.setThumbUrl169\('([^']+)'\)/);
    const thumbMatch = html.match(/html5player\.setThumbUrl\('([^']+)'\)/);
    const rawThumb = (thumb169Match ? thumb169Match[1] : (thumbMatch ? thumbMatch[1] : '')).trim();
    const thumbnailUrl = rawThumb
      ? `${baseUrl.replace(/\/$/, '')}/api/xnxx/proxy-thumb?url=${encodeURIComponent(rawThumb)}`
      : '';

    const hlsMatch = html.match(/html5player\.setVideoHLS\('([^']+)'\)/);
    const highMatch = html.match(/html5player\.setVideoUrlHigh\('([^']+)'\)/);
    const lowMatch = html.match(/html5player\.setVideoUrlLow\('([^']+)'\)/);
    const webUrlMatch = html.match(/html5player\.setVideoURL\('([^']+)'\)/);

    const hlsUrl = hlsMatch ? hlsMatch[1] : '';
    const videoUrlHigh = highMatch ? highMatch[1] : '';
    const videoUrlLow = lowMatch ? lowMatch[1] : '';
    const webUrl = webUrlMatch ? `https://www.xnxx.com${webUrlMatch[1]}` : `https://www.xnxx.com/video-${id}`;

    res.json({
      success: true,
      video: {
        id,
        title,
        thumbnailUrl,
        rawThumbnailUrl: rawThumb,
        hlsUrl,
        videoUrlHigh,
        videoUrlLow,
        url: webUrl,
        embedUrl: `https://www.xnxx.com/embedframe/${id}`,
        platform: 'xnxx',
      },
    });
  } catch (err: any) {
    console.error('[XNXX Video By ID Error]', err);
    res.status(500).json({
      error: 'Failed to fetch XNXX video details',
    });
  }
});

export const getCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = [
    { id: 'trending', label: 'Trending 🔥', query: 'trending' },
    { id: 'khmer', label: 'Khmer 🇰🇭', query: 'khmer' },
    { id: 'asian', label: 'Asian 🌸', query: 'asian' },
    { id: 'japanese', label: 'Japanese 🇯🇵', query: 'japanese' },
    { id: 'korean', label: 'Korean 🇰🇷', query: 'korean' },
    { id: 'thai', label: 'Thai 🇹🇭', query: 'thai' },
    { id: 'vietnamese', label: 'Vietnamese 🇻🇳', query: 'vietnamese' },
    { id: 'amateur', label: 'Amateur 🎥', query: 'amateur' },
    { id: 'milf', label: 'MILF 👠', query: 'milf' },
    { id: 'teen', label: 'Young 🎀', query: 'teen' },
    { id: 'hentai', label: 'Hentai 🎨', query: 'hentai' },
    { id: 'romantic', label: 'Romantic 💕', query: 'romantic' },
    { id: 'blowjob', label: 'Blowjob 💋', query: 'blowjob' },
    { id: 'pov', label: 'POV 👀', query: 'pov' },
    { id: 'massage', label: 'Massage 💆‍♀️', query: 'massage' },
  ];

  res.json({ success: true, categories });
});

export const proxyThumbnail = asyncHandler(async (req: Request, res: Response) => {
  const imageUrl = String(req.query.url ?? '').trim();
  if (!imageUrl || (!imageUrl.startsWith('https://') && !imageUrl.startsWith('http://'))) {
    return res.status(400).send('Invalid or missing image URL');
  }

  try {
    const upstreamRes = await fetch(imageUrl, {
      headers: {
        'User-Agent': XNXX_USER_AGENT,
        Referer: 'https://www.xnxx.com/',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).send(`Failed upstream image fetch: ${upstreamRes.status}`);
    }

    const contentType = upstreamRes.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');

    const buffer = Buffer.from(await upstreamRes.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    console.error('[XNXX Thumb Proxy Error]', err);
    return res.status(500).send('Proxy error');
  }
});
