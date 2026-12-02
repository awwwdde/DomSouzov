import { Link, useParams } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Play } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { PageKicker } from '../components/PageKicker';
import Seo from '../components/Seo';
import { RevealSection } from '../components/Reveal';
import Lightbox, { type LightboxItem } from '../components/Lightbox';
import { fadeUp, transitionBase, useReducedMotionActive } from '../lib/motion';
import { imgAttrs } from '../lib/img';

function mediaUrl(path: string | null | undefined) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('/')) return path;
  return `/${path}`;
}

export default function GalleryCategory() {
  const { slug } = useParams();
  const { lang, content, tx } = useSite();
  const reduced = useReducedMotionActive();
  const gallery = content?.gallery ?? [];
  const categories = content?.gallery_categories ?? [];

  const l = (obj?: { ru: string; en: string }) => (obj ? obj[lang] || obj.ru : '');
  const cat = useMemo(() => categories.find((c) => c.slug === slug), [categories, slug]);
  const catName = cat ? l(cat.name) : '';

  const items = useMemo(
    () => (cat ? gallery.filter((g) => (g.image || g.video_url) && g.category_id === cat.id) : []),
    [gallery, cat],
  );
  const seoImage = items.find((item) => !item.is_video && item.image)?.image;

  const slides: LightboxItem[] = useMemo(
    () => items.map((g) => ({
      src: g.is_video ? '' : mediaUrl(g.image),
      videoSrc: g.is_video ? mediaUrl(g.video_url || g.image) : null,
      alt: l(g.caption),
      caption: l(g.caption) || undefined,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, lang],
  );

  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [aspectRatios, setAspectRatios] = useState<Record<number, number>>({});
  const [viewportWidth, setViewportWidth] = useState(1024);
  const openItem = (index: number) => { setIdx(index); setOpen(true); };
  useEffect(() => {
    const updateWidth = () => setViewportWidth(window.innerWidth);
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);
  const setMediaAspect = (id: number, width: number, height: number) => {
    if (!width || !height) return;
    const ratio = width / height;
    setAspectRatios((current) => current[id] === ratio ? current : { ...current, [id]: ratio });
  };

  if (!cat) {
    return (
      <RevealSection className="flex min-h-[60vh] flex-col justify-center border-b border-line bg-paper px-5 py-28 md:px-12">
        <Seo title={lang === 'ru' ? 'Раздел не найден — Галерея' : 'Section not found'} path={`gallery/${slug}`} lang={lang} noindex />
        <PageKicker>{tx('gallery_title')}</PageKicker>
        <h1 className="mt-4 font-heading text-[clamp(40px,6vw,96px)] font-bold uppercase leading-[0.86] tracking-[0.04em]">
          {tx('gallery_not_found')}
        </h1>
        <Link to="/gallery" className="mt-8 inline-flex text-[11px] font-bold uppercase tracking-[0.18em] text-ink underline underline-offset-4 hover:text-accent">
          ← {tx('gallery_back')}
        </Link>
      </RevealSection>
    );
  }

  return (
    <>
      <Seo
        title={`${catName} — Галерея · Дом Союзов`}
        description={lang === 'ru' ? `${catName}: фотографии Дома Союзов.` : `${catName}: photographs of the House of Unions.`}
        path={`gallery/${cat.slug}`}
        image={seoImage ? mediaUrl(seoImage) : undefined}
        lang={lang}
      />

      {/* HERO */}
      <RevealSection className="grid gap-8 border-b border-line bg-paper px-5 pb-12 pt-28 md:grid-cols-[1.1fr_1fr] md:px-12 md:pb-14 md:pt-32">
        <div>
          <PageKicker>
            <Link to="/gallery" className="hover:text-accent">{tx('gallery_title')}</Link>
            {' · '}
            <span>{catName}</span>
          </PageKicker>
          <h1 className="font-heading text-[clamp(48px,8vw,128px)] font-bold uppercase leading-[0.86] tracking-[0.04em] text-ink">
            {catName}
          </h1>
        </div>
        <p className="self-end text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
          {items.length} {lang === 'ru' ? mediaWord(items.length) : items.length === 1 ? 'item' : 'items'}
        </p>
      </RevealSection>

      {/* Адаптивная сетка с одинаковым форматом карточек */}
      <section className="px-5 py-12 md:px-12 md:py-16">
        {items.length === 0 ? (
          <p className="border-y border-line py-16 text-center text-sm text-muted">
            {tx('gallery_empty')}
          </p>
        ) : (
          <div className="flex flex-wrap items-start gap-4">
            {items.map((g, i) => {
              const isVideo = !!g.is_video && !!(g.video_url || g.image);
              const caption = l(g.caption);
              const aspectRatio = aspectRatios[g.id] || 16 / 9;
              const mediaHeight = viewportWidth >= 1024 ? 360 : viewportWidth >= 640 ? 280 : 220;
              const availableWidth = viewportWidth >= 768 ? viewportWidth - 96 : viewportWidth - 40;
              const mediaWidth = Math.max(1, Math.min(Math.round(mediaHeight * aspectRatio), availableWidth));
              const imageSizes = `(min-width:1024px) ${Math.round(360 * aspectRatio)}px, (min-width:640px) ${Math.round(280 * aspectRatio)}px, ${Math.round(220 * aspectRatio)}px`;
              const inner = (
                <>
                  {isVideo ? <video
                    src={mediaUrl(g.video_url || g.image)}
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => setMediaAspect(g.id, e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
                    className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-ds group-hover:scale-[1.05]"
                  /> : <img
                    {...imgAttrs(mediaUrl(g.image), imageSizes, Math.round(360 * aspectRatio))}
                    alt={caption}
                    loading="lazy"
                    decoding="async"
                    onLoad={(e) => setMediaAspect(g.id, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                    className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-ds group-hover:scale-[1.05]"
                  />}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" />
                  {caption ? (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 p-4 text-[12px] font-bold uppercase tracking-[0.12em] text-paper opacity-0 transition duration-500 group-hover:translate-y-0 group-hover:opacity-100">
                      {caption}
                    </div>
                  ) : null}
                  {isVideo ? (
                    <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent/90 text-paper shadow-lg transition group-hover:scale-110">
                      <Play size={22} strokeWidth={1.8} className="ml-0.5" />
                    </span>
                  ) : null}
                </>
              );
              const cls = 'group relative block h-[220px] shrink-0 overflow-hidden border border-line bg-paper-soft sm:h-[280px] lg:h-[360px]';
              return (
                <motion.div
                  key={g.id}
                  variants={fadeUp(reduced)}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true, amount: 0.1 }}
                  className="shrink-0"
                  style={{ width: mediaWidth }}
                  transition={reduced ? { duration: 0 } : { ...transitionBase, delay: Math.min((i % 8) * 0.04, 0.3) }}
                >
                  <button type="button" onClick={() => openItem(i)} className={`${cls} text-left`} aria-label={caption || (isVideo ? 'video' : 'photo')}>
                    {inner}
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}

        <div className="mt-12 border-t border-line pt-8">
          <Link to="/gallery" className="inline-flex text-[11px] font-bold uppercase tracking-[0.18em] text-ink underline underline-offset-4 transition hover:text-accent">
            ← {tx('gallery_all_themes')}
          </Link>
        </div>
      </section>

      <Lightbox open={open} onClose={() => setOpen(false)} items={slides} index={idx} onIndexChange={setIdx} />
    </>
  );
}

function mediaWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'материал';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'материала';
  return 'материалов';
}
