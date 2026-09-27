import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';

const XNXX_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface XnxxVideoRaw {
  id: string; // EID (e.g. ujlp7e)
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
  const blockRegex = /<div\s+id="video_([^"]+)"[\s\S]*?(?=<div\s+id="video_|$)/g;

  let match;
  while ((match = blockRegex.exec(html)) !== null) {
    const block = match[0];
    const divId = match[1];

    // Canonical ID must be EID (link or data-eid) so embedframe and streams work!
    const linkMatch = block.match(/<a\s+href="\/video-([^"/]+)(?:\/([^"]*))?"/);
    const dataEidMatch = block.match(/data-eid="([^"]+)"/);
    const dataIdMatch = block.match(/data-id="([^"]+)"/);

    const videoId = (linkMatch ? linkMatch[1] : (dataEidMatch ? dataEidMatch[1] : divId)).trim();
    if (!videoId) continue;

    const slug = linkMatch && linkMatch[2] ? linkMatch[2] : '';
    const numericId = dataIdMatch ? dataIdMatch[1] : undefined;

    // Title
    const titleMatch = block.match(/title="([^"]+)"/);
    const title = titleMatch ? titleMatch[1].trim() : 'Untitled Video';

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

    videos.push({
      id: videoId,
      numericId,
      title,
      duration,
      views,
      thumbnailUrl,
      previewVideoUrl,
      url: slug ? `https://www.xnxx.com/video-${videoId}/${slug}` : `https://www.xnxx.com/video-${videoId}`,
      embedUrl: `https://www.xnxx.com/embedframe/${videoId}`,
      platform: 'xnxx',
    });
  }

  return videos;
}

async function fetchWithFailover(urls: string[]): Promise<{ res: globalThis.Response; text: string } | null> {
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': XNXX_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 500) {
          return { res, text };
        }
      }
    } catch (err: any) {
      console.warn(`[Upstream Fetch Fail] ${url}:`, err.message || err);
    }
  }
  return null;
}

export const searchXnxx = asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? '').trim() || 'trending';
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  const baseUrl = process.env.BACKEND_URL || 'https://happy-hub-1tzq.onrender.com';

  const pageIndex = page - 1;
  const targetUrls = [
    `https://www.xnxx.com/search/${encodeURIComponent(q)}/${pageIndex}`,
    `https://www.xvideos.com/?k=${encodeURIComponent(q)}&p=${page}`,
  ];

  try {
    const upstream = await fetchWithFailover(targetUrls);

    if (!upstream) {
      return res.status(502).json({
        error: 'Unable to reach video upstream servers',
        videos: [],
      });
    }

    const videos = parseXnxxHtml(upstream.text, baseUrl);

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
      hasMore: unique.length >= 15,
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
  const embedUrls = [
    `https://www.xnxx.com/embedframe/${encodeURIComponent(id)}`,
    `https://www.xvideos.com/embedframe/${encodeURIComponent(id)}`,
  ];

  try {
    const upstream = await fetchWithFailover(embedUrls);

    if (!upstream) {
      return res.status(404).json({
        error: 'Video not found on upstream server',
      });
    }

    const html = upstream.text;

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
      signal: AbortSignal.timeout(12000),
    });

    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).send(`Failed upstream image fetch: ${upstreamRes.status}`);
    }

    const contentType = upstreamRes.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400, immutable');

    const buffer = Buffer.from(await upstreamRes.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    console.error('[XNXX Thumb Proxy Error]', err);
    return res.status(500).send('Proxy error');
  }
});
