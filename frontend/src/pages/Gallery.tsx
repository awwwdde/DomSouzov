import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { useSite } from '../context/SiteContext';
import { PageKicker } from '../components/PageKicker';
import Seo from '../components/Seo';
import { RevealItem, RevealList, RevealSection } from '../components/Reveal';
import { imgAttrs } from '../lib/img';

function mediaUrl(path: string | null | undefined) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('/')) return path;
  return `/${path}`;
}

export default function Gallery() {
  const { lang, content, t, tx } = useSite();
  const categories = content?.gallery_categories ?? [];
  const items = content?.gallery ?? [];

  const title = tx('gallery_title');
  const lead =
    tx('gallery_lead');

  const l = (obj?: { ru: string; en: string }) => (obj ? obj[lang] || obj.ru : '');

  // Показываем все категории, в том числе пустые и содержащие только видео.
  const blocks = useMemo(() => {
    return categories
      .map((c) => {
        const categoryItems = items.filter((g) => g.category_id === c.id && (g.image || g.video_url));
        const photos = categoryItems.filter((g) => !g.is_video && g.image);
        const video = categoryItems.find((g) => g.is_video);
        return {
          c,
          coverVideo: c.cover_video || video?.video_url || (video?.is_video ? video.image : '') || '',
          cover: c.cover_image || photos[0]?.image || '',
          count: categoryItems.length,
        };
      })
      .sort((a, b) => a.c.order - b.c.order);
  }, [categories, items]);

  return (
    <>
      <Seo title={`${title} — Дом Союзов`} description={lead} path="gallery" lang={lang} keywords={['галерея', 'фото', 'интерьеры', 'съёмки']} />

      <RevealSection className="border-b border-line bg-paper px-5 pb-14 pt-28 md:px-12 md:pb-16 md:pt-32">
        <PageKicker>{tx('gallery_kicker')}</PageKicker>
        <h1 className="font-heading text-[clamp(52px,9vw,140px)] font-bold uppercase leading-[0.86] tracking-[0.04em] text-ink">
          {title}
        </h1>
      </RevealSection>

      {blocks.length === 0 ? (
        <section className="px-5 py-20 text-center text-sm text-muted md:px-12">
          {tx('gallery_empty_all')}
        </section>
      ) : (
        <RevealList className="grid grid-cols-1 gap-4 px-5 pb-20 pt-10 sm:grid-cols-2 md:px-12 lg:grid-cols-3">
          {blocks.map(({ c, cover, coverVideo, count }) => (
            <RevealItem key={c.id}>
              <Link
                to={`/gallery/${c.slug}`}
                className="group relative flex aspect-[4/5] flex-col justify-end overflow-hidden border border-line bg-paper-soft"
              >
                {coverVideo ? (
                  <video
                    src={mediaUrl(coverVideo)}
                    poster={cover ? mediaUrl(cover) : undefined}
                    muted
                    playsInline
                    preload="metadata"
                    className="absolute inset-0 h-full w-full object-cover transition duration-[900ms] ease-ds group-hover:scale-[1.06]"
                  />
                ) : cover ? (
                  <img
                    {...imgAttrs(mediaUrl(cover), '(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw', 1280)}
                    alt={l(c.name)}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover transition duration-[900ms] ease-ds group-hover:scale-[1.06]"
                  />
                ) : (
                  <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-paper-soft via-paper to-paper-soft">
                    <span className="font-heading text-5xl font-bold uppercase tracking-[0.12em] text-ink/10">ДС</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent transition duration-500 group-hover:from-ink/90" />
                <div className="relative z-[1] flex items-end justify-between gap-4 p-6">
                  <div>
                    <span className="block font-heading text-[clamp(26px,3vw,44px)] font-bold uppercase leading-[0.95] tracking-[0.03em] text-paper">
                      {l(c.name)}
                    </span>
                    <span className="mt-2 inline-block text-[11px] font-bold uppercase tracking-[0.18em] text-paper/70">
                      {count === 0
                        ? (lang === 'ru' ? 'Пока нет материалов' : 'No media yet')
                        : `${count} ${lang === 'ru' ? mediaWord(count) : count === 1 ? 'item' : 'items'}`}
                    </span>
                  </div>
                  <span
                    aria-hidden
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-paper/40 text-paper transition group-hover:border-accent group-hover:bg-accent"
                  >
                    →
                  </span>
                </div>
              </Link>
            </RevealItem>
          ))}
        </RevealList>
      )}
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
