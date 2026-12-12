import { useParams, Link } from 'react-router-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSite } from '../context/SiteContext';
import type { NewsArticle, NewsMedia } from '../types';
import { getNewsItem } from '../api/client';
import { PageKicker } from '../components/PageKicker';
import Seo, { SITE_NAME, SITE_URL } from '../components/Seo';
import ActionButton from '../components/ActionButton';
import Lightbox, { type LightboxItem } from '../components/Lightbox';
import { getLenis } from '../components/SmoothScrollProvider';
import { formatNewsLongDate, formatNewsShortDate } from '../lib/newsDates';
import { parseContentBlocks, firstTextBlock } from '../lib/richText';
import { imgAttrs } from '../lib/img';
import RelatedMedia from '../components/RelatedMedia';

function mediaUrl(path: string) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('/')) return path;
  return `/${path}`;
}

export default function NewsDetail() {
  const { id } = useParams<{ id: string }>();
  const { lang, content, tx } = useSite();
  const [article, setArticle] = useState<NewsArticle | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    // Разворачиваем колонки после загрузки полного текста, чтобы порядок прокрутки не менялся.
    const fromCache = content?.news.find((n) => n.id === Number(id));
    if (fromCache && fromCache.full !== false) {
      setArticle(fromCache);
    } else {
      getNewsItem(Number(id))
        .then((n) => alive && setArticle(n))
        .catch(() => { if (alive && fromCache) setArticle(fromCache); });
    }
    return () => {
      alive = false;
    };
  }, [id, content]);

  const l = (obj: { ru: string; en: string }) => obj[lang] || obj.ru;

  const gallery = useMemo(() => (article?.gallery ?? []).filter((m) => m && m.url), [article]);
  /** Лайтбокс — только для фото; видео проигрывается прямо в карточке. */
  const imageUrls = useMemo(() => gallery.filter((m) => m.type !== 'video').map((m) => m.url), [gallery]);

  const lightboxItems: LightboxItem[] = useMemo(() => {
    if (!article) return [];
    return imageUrls.map((src) => ({ src: mediaUrl(src), alt: l(article.title) }));
  }, [article, imageUrls, lang]);

  if (!article) {
    return (
      <div className="px-5 pt-28 text-sm text-muted md:px-12 md:pt-32">
        {tx('common_loading')}
      </div>
    );
  }

  const dayHeader = formatNewsShortDate(article, lang);
  const contentBlocks = parseContentBlocks(l(article.content));
  const excerpt = l(article.excerpt).trim();

  // Сначала та же рубрика, затем добираем остальными — в ряду всегда 3 карточки.
  const related = (() => {
    const others = (content?.news ?? []).filter((n) => n.id !== article.id);
    const sameTag = others.filter((n) => n.tag.ru === article.tag.ru);
    const rest = others.filter((n) => n.tag.ru !== article.tag.ru);
    return [...sameTag, ...rest].slice(0, 3);
  })();

  // Подпись под фотографиями новости — в самом низу, после последнего фото/видео.
  const photoCredit = tx('news_photo_credit');

  const seoDesc = excerpt || firstTextBlock(contentBlocks).slice(0, 200) || l(article.title);
  const seoImage = article.image ? mediaUrl(article.image) : undefined;

  const openImage = (url: string) => {
    const i = imageUrls.indexOf(url);
    if (i >= 0) {
      setLightboxIndex(i);
      setLightboxOpen(true);
    }
  };

  const mediaItems: NewsMedia[] = gallery.length
    ? gallery
    : article.image ? [{ url: article.image, type: 'image' }] : [];
  const mediaClass = 'aspect-[auto_16/9] w-full object-contain group-data-[pinned]/news:max-h-[calc(100dvh-8rem-2px)]';
  const renderMedia = (media: NewsMedia, index: number) => {
    const key = `${media.url}-${index}`;

    if (media.type === 'video') {
      return (
        <div key={key} className="w-full overflow-hidden border border-line bg-ink">
          <video
            src={mediaUrl(media.url)}
            controls
            playsInline
            preload="metadata"
            className={mediaClass}
          />
        </div>
      );
    }

    const image = (
      <img
        {...imgAttrs(mediaUrl(media.url), '(min-width:1024px) 55vw, 100vw', 1024)}
        alt={l(article.title)}
        loading={index === 0 ? 'eager' : 'lazy'}
        decoding="async"
        className={`${mediaClass} motion-safe:transition motion-safe:duration-700 motion-safe:group-hover:scale-[1.02]`}
      />
    );

    return gallery.length > 0 ? (
      <button
        key={key}
        type="button"
        onClick={() => openImage(media.url)}
        className="group relative block w-full overflow-hidden border border-line bg-paper-soft focus-visible:z-[1] focus-visible:-outline-offset-2"
      >
        {image}
      </button>
    ) : (
      <div key={key} className="w-full overflow-hidden border border-line bg-paper-soft">{image}</div>
    );
  };
  const text = (
    <>
      <div className="space-y-4 text-justify text-[16px] leading-[1.75] text-ink-soft [overflow-wrap:anywhere] [text-align-last:start]">
        {contentBlocks.length > 0
          ? contentBlocks.map((b, i) =>
              b.type === 'image' ? (
                <img
                  key={i}
                  {...imgAttrs(mediaUrl(b.url), '(min-width:1024px) 640px, 100vw', 768)}
                  alt={b.alt}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[auto_16/9] h-auto w-full"
                />
              ) : (
                <p key={i}>{b.value}</p>
              ),
            )
          : excerpt ? <p>{excerpt}</p> : null}
      </div>

      <aside className="mt-8 flex flex-col gap-6 border-t border-line pt-8">
        <dl className="grid gap-4 text-sm">
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{tx('news_label_date')}</dt>
            <dd className="mt-1 text-ink-soft">{formatNewsLongDate(article, lang) || dayHeader}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{tx('news_label_category')}</dt>
            <dd className="mt-1 text-ink-soft">{l(article.tag)}</dd>
          </div>
        </dl>
        <ActionButton to="/news" text={tx('news_all')} />
      </aside>
    </>
  );

  return (
    <>
      <Seo
        title={`${l(article.title)} · ${SITE_NAME}`}
        description={seoDesc}
        path={`news/${article.id}`}
        image={seoImage}
        type="article"
        lang={lang}
        keywords={[l(article.tag), l(article.title), 'новости Дома Союзов', 'афиша Москва']}
        articleTags={[l(article.tag)]}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: l(article.title),
            description: seoDesc,
            image: seoImage ? (seoImage.startsWith('http') ? seoImage : `${SITE_URL}${seoImage}`) : undefined,
            articleSection: l(article.tag),
            inLanguage: lang === 'ru' ? 'ru-RU' : 'en-US',
            datePublished: article.created_at ?? undefined,
            dateModified: article.created_at ?? undefined,
            author: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
            publisher: {
              '@type': 'Organization',
              name: SITE_NAME,
              url: SITE_URL,
              logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo-house.svg` },
            },
            mainEntityOfPage: `${SITE_URL}/news/${article.id}`,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: tx('common_crumb_home'), item: SITE_URL },
              { '@type': 'ListItem', position: 2, name: tx('news_title'), item: `${SITE_URL}/news` },
              { '@type': 'ListItem', position: 3, name: l(article.title), item: `${SITE_URL}/news/${article.id}` },
            ],
          },
        ]}
      />

      {/* Шапка — как у афиши */}
      <header className="border-b border-line bg-paper px-5 pb-10 pt-28 md:px-12 md:pb-14 md:pt-32">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1">
            <PageKicker>
              <Link to="/">{tx('common_crumb_home')}</Link>
              {' · '}
              <Link to="/news">{tx('news_title')}</Link>
              {' · '}
              <span>{l(article.tag)}</span>
            </PageKicker>
            <h1 className="font-heading text-[clamp(44px,7vw,104px)] font-bold uppercase leading-[0.9] tracking-[0.03em] text-ink">
              {l(article.title)}
            </h1>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
              {tx('news_label_date')}
            </div>
            <div className="mt-2 font-heading text-[clamp(22px,3vw,36px)] font-bold tabular-nums text-ink">{dayHeader}</div>
          </div>
        </div>
      </header>

      <section className={`mx-auto w-full px-5 py-12 md:px-12 ${mediaItems.length ? 'max-w-[1600px]' : 'max-w-[736px]'}`}>
        {mediaItems.length ? (
          <NewsColumns
            text={text}
            media={(
              <>
                {mediaItems.map(renderMedia)}
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{photoCredit}</p>
              </>
            )}
          />
        ) : text}
      </section>

      {/* Похожие новости */}
      {related.length > 0 ? (
        <section className="border-t border-line bg-paper px-5 py-16 md:px-12">
          <div className="mx-auto max-w-[1600px]">
            <h2 className="mb-10 font-heading text-[clamp(28px,4vw,56px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink">
              {tx('news_more')}
            </h2>
            <div className="grid gap-10 md:grid-cols-3 md:gap-8">
              {related.map((nw) => (
                <Link key={nw.id} to={`/news/${nw.id}`} className="group flex flex-col">
                  <RelatedMedia src={nw.image ? mediaUrl(nw.image) : null} alt={l(nw.title)} />
                  <div className="mt-4 flex items-baseline justify-between gap-3 border-b border-ink pb-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-ink-soft">
                    <span>{l(nw.tag)}</span>
                    <span className="tabular-nums">{formatNewsShortDate(nw, lang)}</span>
                  </div>
                  <h3 className="mt-3 font-heading text-lg font-bold uppercase leading-[1.1] tracking-[0.02em] text-ink transition group-hover:text-accent">
                    {l(nw.title)}
                  </h3>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <Lightbox
        open={lightboxOpen && lightboxItems.length > 0}
        onClose={() => setLightboxOpen(false)}
        items={lightboxItems}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
      />
    </>
  );
}

function NewsColumns({ text, media }: { text: ReactNode; media: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const track = trackRef.current!;
    const stage = stageRef.current!;
    const textPane = textRef.current!;
    const mediaPane = mediaRef.current!;
    const desktop = window.matchMedia('(min-width: 64rem) and (min-height: 28rem)');
    let stickyTop = 0;
    let textDistance = 0;
    let mediaDistance = 0;
    let textTop = 0;
    let mediaTop = 0;
    const progress = () => stickyTop - track.getBoundingClientRect().top;

    // Один скролл страницы по очереди продвигает две колонки общей закреплённой области.
    const update = () => {
      if (!desktop.matches) return;
      const travelled = Math.max(0, progress());
      textPane.scrollTop = Math.min(travelled, textDistance);
      mediaPane.scrollTop = Math.min(Math.max(0, travelled - textDistance), mediaDistance);
      textTop = textPane.scrollTop;
      mediaTop = mediaPane.scrollTop;
    };

    const measure = () => {
      track.toggleAttribute('data-pinned', desktop.matches);
      if (!desktop.matches) {
        track.style.removeProperty('min-height');
        return;
      }

      stickyTop = parseFloat(window.getComputedStyle(stage).top);
      textDistance = Math.max(0, textPane.scrollHeight - textPane.clientHeight);
      mediaDistance = Math.max(0, mediaPane.scrollHeight - mediaPane.clientHeight);
      track.style.minHeight = `${stage.offsetHeight + textDistance + mediaDistance}px`;
      update();
    };

    // Браузер может сам прокрутить колонку при переходе к кнопке с клавиатуры.
    const syncPane = (position: number, previous: number, offset: number) => {
      if (!desktop.matches || position === previous) return;
      const top = window.scrollY - progress() + offset + position;
      const lenis = getLenis();
      if (lenis) {
        lenis.resize();
        lenis.scrollTo(top, { immediate: true, force: true });
      } else {
        window.scrollTo({ top, behavior: 'instant' });
      }
      update();
    };
    const syncText = () => syncPane(textPane.scrollTop, textTop, 0);
    const syncMedia = () => syncPane(mediaPane.scrollTop, mediaTop, textDistance);

    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    resize.observe(textPane.firstElementChild!);
    resize.observe(mediaPane.firstElementChild!);
    desktop.addEventListener('change', measure);
    window.addEventListener('scroll', update, { passive: true });
    textPane.addEventListener('scroll', syncText, { passive: true });
    mediaPane.addEventListener('scroll', syncMedia, { passive: true });
    return () => {
      resize.disconnect();
      desktop.removeEventListener('change', measure);
      window.removeEventListener('scroll', update);
      textPane.removeEventListener('scroll', syncText);
      mediaPane.removeEventListener('scroll', syncMedia);
    };
  }, []);

  return (
    <div ref={trackRef} className="group/news">
      <div ref={stageRef} className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-x-14 group-data-[pinned]/news:sticky group-data-[pinned]/news:top-28 group-data-[pinned]/news:max-h-[calc(100dvh-8rem)] group-data-[pinned]/news:grid-rows-[minmax(0,1fr)]">
        <div ref={textRef} className="min-w-0 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-line lg:pl-8 group-data-[pinned]/news:min-h-0 group-data-[pinned]/news:overflow-hidden">
          <div className="pb-6">{text}</div>
        </div>
        <div ref={mediaRef} className="min-w-0 lg:col-start-1 lg:row-start-1 group-data-[pinned]/news:min-h-0 group-data-[pinned]/news:overflow-hidden">
          <div className="flex flex-col gap-4">{media}</div>
        </div>
      </div>
    </div>
  );
}
