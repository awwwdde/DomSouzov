/** Ссылка на видео (YouTube / Rutube / VK Видео) → URL для <iframe>.
 *  Неизвестный сервис → null (такую ссылку показываем просто ссылкой).
 *  Хосты должны совпадать с frame-src в CSP (backend/main.py). */
export function toEmbedUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, '');

  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id =
      u.searchParams.get('v') ||
      u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1];
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === 'rutube.ru') {
    const id = u.pathname.match(/^\/(?:video|play\/embed|shorts)\/([0-9a-f]+)/i)?.[1];
    return id ? `https://rutube.ru/play/embed/${id}` : null;
  }
  if (host === 'vk.com' || host === 'vkvideo.ru') {
    if (u.pathname === '/video_ext.php') return `https://vkvideo.ru/video_ext.php${u.search}`;
    // vk.com/video-123_456, vkvideo.ru/video-123_456, vk.com/clip-123_456
    const m = (u.pathname + u.search).match(/(?:video|clip)(-?\d+)_(\d+)/);
    return m ? `https://vkvideo.ru/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2` : null;
  }
  return null;
}
