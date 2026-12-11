import { useParams, Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useSite } from '../context/SiteContext';
import type { NewsArticle, NewsMedia } from '../types';
import { getNewsItem } from '../api/client';
import { PageKicker } from '../components/PageKicker';
import Seo, { SITE_NAME, SITE_URL } from '../components/Seo';
import ActionButton from '../components/ActionButton';
import Lightbox, { type LightboxItem } from '../components/Lightbox';
import { formatNewsLongDate, formatNewsShortDate } from '../lib/newsDates';
import { parseContentBlocks, firstTextBlock } from '../lib/richText';
import { fadeUp, transitionBase, useReducedMotionActive } from '../lib/motion';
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
  const reduced = useReducedMotionActive();

  useEffect(() => {
    if (!id) return;
    let alive = true;
    // Из общего кэша показываем сразу (он без полного текста), полное — догружаем.
    const fromCache = content?.news.find((n) => n.id === Number(id));
    if (fromCache) setArticle(fromCache);
    if (!fromCache || fromCache.full === false) {
      getNewsItem(Number(id)).then((n) => alive && setArticle(n)).catch(() => {});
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

  const firstMedia = gallery[0] ?? (article.image ? { url: article.image, type: 'image' as const } : null);
  const hasGalleryTail = gallery.length > 1;
  const renderMedia = (media: NewsMedia, index: number, pinned = false) => {
    const height = pinned ? 'lg:max-h-[max(14rem,calc(100svh-8rem))]' : '';
    const key = `${media.url}-${index}`;
    const animation = {
      variants: fadeUp(reduced),
      initial: 'hidden',
      whileInView: 'show',
      viewport: { once: true, amount: 0.15 },
      transition: reduced ? { duration: 0 } : transitionBase,
    };

    if (media.type === 'video') {
      return (
        <motion.div key={key} className="w-full overflow-hidden border border-line bg-ink" {...animation}>
          <video
            src={mediaUrl(media.url)}
            controls
            playsInline
            preload="metadata"
            className={`w-full object-contain ${height}`}
          />
        </motion.div>
      );
    }

    const image = (
      <img
        {...imgAttrs(mediaUrl(media.url), '(min-width:1024px) 55vw, 100vw', 1024)}
        alt={l(article.title)}
        loading={pinned ? 'eager' : 'lazy'}
        decoding="async"
        className={`w-full object-contain transition duration-700 group-hover:scale-[1.02] ${height}`}
      />
    );

    return gallery.length > 0 ? (
      <motion.button
        key={key}
        type="button"
        onClick={() => openImage(media.url)}
        className="group block w-full overflow-hidden border border-line bg-paper-soft"
        {...animation}
      >
        {image}
      </motion.button>
    ) : (
      <div className="w-full overflow-hidden border border-line bg-paper-soft">{image}</div>
    );
  };
  const credit = <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{photoCredit}</p>;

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

      <section className={`mx-auto grid w-full max-w-[1600px] gap-4 px-5 py-12 md:px-12 lg:gap-x-14 ${firstMedia ? 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]' : 'lg:max-w-[736px]'}`}>
        <div className={`min-w-0 pb-6 ${firstMedia ? 'lg:col-start-2 lg:row-start-1 lg:border-l lg:border-line lg:pl-8' : ''}`}>
          {/* Текст статьи */}
          <div className="space-y-4 text-justify text-[16px] leading-[1.75] text-ink-soft [text-align-last:start]">
            {contentBlocks.length > 0
              ? contentBlocks.map((b, i) =>
                  b.type === 'image' ? (
                    <img
                      key={i}
                      {...imgAttrs(mediaUrl(b.url), '(min-width:1024px) 640px, 100vw', 768)}
                      alt={b.alt}
                      loading="lazy"
                      decoding="async"
                      className="h-auto w-full"
                    />
                  ) : (
                    <p key={i}>{b.value}</p>
                  )
                )
              : excerpt
                ? <p>{excerpt}</p>
                : null}
          </div>

          {/* Инфо о новости: дата, рубрика, кнопка */}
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
        </div>

        {firstMedia ? (
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            {/* Первая фотография закреплена на высоту строки с текстом. */}
            <div className="flex flex-col gap-4 lg:sticky lg:top-28">
              {renderMedia(firstMedia, 0, true)}
              {!hasGalleryTail ? credit : null}
            </div>
          </div>
        ) : null}
        {hasGalleryTail ? (
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1">
            {gallery.slice(1).map((media, index) => renderMedia(media, index + 1))}
            {credit}
          </div>
        ) : null}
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
