import { useParams, Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useSite } from '../context/SiteContext';
import type { BlogPost } from '../types';
import { getBlogPost } from '../api/client';
import { PageKicker } from '../components/PageKicker';
import Seo, { SITE_NAME, SITE_URL } from '../components/Seo';
import ActionButton from '../components/ActionButton';
import Lightbox, { type LightboxItem } from '../components/Lightbox';
import { parseContentBlocks, firstTextBlock, mediaUrl } from '../lib/richText';
import { fadeUp, transitionBase, useReducedMotionActive } from '../lib/motion';
import { imgAttrs } from '../lib/img';
import { toEmbedUrl } from '../lib/video';
import { BlogCard, blogCover, formatBlogDate } from './Blog';

export default function BlogDetail() {
  const { id } = useParams<{ id: string }>();
  const { lang, content } = useSite();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [missing, setMissing] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const reduced = useReducedMotionActive();

  useEffect(() => {
    if (!id) return;
    let alive = true;
    // Из общего кэша показываем сразу (он без полного текста), полное — догружаем.
    const fromCache = content?.blog?.find((p) => p.id === Number(id));
    if (fromCache) setPost(fromCache);
    if (!fromCache || fromCache.full === false) {
      getBlogPost(Number(id))
        .then((p) => alive && setPost(p))
        .catch(() => alive && !fromCache && setMissing(true));
    }
    return () => {
      alive = false;
    };
  }, [id, content]);

  const l = (obj: { ru: string; en: string }) => obj[lang] || obj.ru;

  const media = useMemo(() => (post?.media ?? []).filter((m) => m && m.url), [post]);
  /** Фото для лайтбокса: обложка + фото из медиа (без повторов). */
  const imageUrls = useMemo(() => {
    const urls = media.filter((m) => m.type === 'image').map((m) => m.url);
    const cover = post ? blogCover(post) : null;
    return cover && !urls.includes(cover) ? [cover, ...urls] : urls;
  }, [media, post]);
  const lightboxItems: LightboxItem[] = useMemo(
    () => (post ? imageUrls.map((src) => ({ src: mediaUrl(src), alt: l(post.title) })) : []),
    [post, imageUrls, lang]
  );

  if (!post) {
    return (
      <div className="px-5 pt-28 text-sm text-muted md:px-12 md:pt-32">
        {missing
          ? lang === 'ru' ? 'Запись не найдена.' : 'Post not found.'
          : lang === 'ru' ? 'Загрузка...' : 'Loading...'}
      </div>
    );
  }

  const blocks = parseContentBlocks(l(post.content));
  const excerpt = l(post.excerpt).trim();
  const cover = blogCover(post);
  // Обложка не повторяется в галерее, если это то же первое фото.
  const galleryMedia = post.image ? media : media.filter((m) => m.url !== cover);
  const date = formatBlogDate(post, lang);
  const tag = l(post.tag);

  const more = (content?.blog ?? []).filter((p) => p.id !== post.id).slice(0, 3);

  const seoDesc = excerpt || firstTextBlock(blocks).slice(0, 200) || l(post.title);
  const seoImage = cover ? mediaUrl(cover) : undefined;

  const openImage = (url: string) => {
    const i = imageUrls.indexOf(url);
    if (i >= 0) {
      setLightboxIndex(i);
      setLightboxOpen(true);
    }
  };

  const reveal = {
    variants: fadeUp(reduced),
    initial: 'hidden',
    whileInView: 'show',
    viewport: { once: true, amount: 0.15 },
    transition: reduced ? { duration: 0 } : transitionBase,
  } as const;

  return (
    <>
      <Seo
        title={`${l(post.title)} · Блог · ${SITE_NAME}`}
        description={seoDesc}
        path={`blog/${post.id}`}
        image={seoImage}
        type="article"
        lang={lang}
        keywords={[tag, l(post.title), 'блог Дома Союзов'].filter(Boolean)}
        articleTags={tag ? [tag] : undefined}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: l(post.title),
            description: seoDesc,
            image: seoImage ? (seoImage.startsWith('http') ? seoImage : `${SITE_URL}${seoImage}`) : undefined,
            inLanguage: lang === 'ru' ? 'ru-RU' : 'en-US',
            datePublished: post.created_at ?? undefined,
            author: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
            mainEntityOfPage: `${SITE_URL}/blog/${post.id}`,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: lang === 'ru' ? 'Главная' : 'Home', item: SITE_URL },
              { '@type': 'ListItem', position: 2, name: lang === 'ru' ? 'Блог' : 'Blog', item: `${SITE_URL}/blog` },
              { '@type': 'ListItem', position: 3, name: l(post.title), item: `${SITE_URL}/blog/${post.id}` },
            ],
          },
        ]}
      />

      <header className="border-b border-line bg-paper pb-10 pt-28 md:pb-14 md:pt-32">
        <div className="mx-auto w-full max-w-[1600px] px-5 md:px-12">
          <PageKicker>
            <Link to="/">{lang === 'ru' ? 'Главная' : 'Home'}</Link>
            {' · '}
            <Link to="/blog">{lang === 'ru' ? 'Блог' : 'Blog'}</Link>
            {tag ? (
              <>
                {' · '}
                <span>{tag}</span>
              </>
            ) : null}
          </PageKicker>
          <h1 className="max-w-[1200px] font-heading text-[clamp(40px,6.5vw,96px)] font-bold uppercase leading-[0.92] tracking-[0.03em] text-ink">
            {l(post.title)}
          </h1>
          {date ? (
            <time
              dateTime={post.created_at ?? undefined}
              className="mt-6 block font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-muted"
            >
              {date}
            </time>
          ) : null}
        </div>
      </header>

      {cover ? (
        <div className="mx-auto w-full max-w-[1600px] px-5 pt-10 md:px-12 md:pt-14">
          <button type="button" onClick={() => openImage(cover)} className="block w-full overflow-hidden bg-paper-soft">
            <img
              {...imgAttrs(mediaUrl(cover), '(min-width:1600px) 1504px, 100vw', 1280)}
              alt={l(post.title)}
              decoding="async"
              className="max-h-[78vh] w-full object-cover"
            />
          </button>
        </div>
      ) : null}

      {/* Текст — читаемая колонка; лид крупнее */}
      <section className="mx-auto w-full max-w-[1600px] px-5 py-12 md:px-12 md:py-16">
        <div lang={lang} className="mx-auto max-w-[760px]">
          {excerpt ? (
            <p className="mb-10 font-heading text-[clamp(20px,1.9vw,28px)] font-bold uppercase leading-[1.25] tracking-[0.02em] text-ink">
              {excerpt}
            </p>
          ) : null}
          <div className="space-y-6 text-[17px] leading-[1.8] text-ink-soft">
            {blocks.map((b, i) =>
              b.type === 'image' ? (
                <figure key={i} className="my-10">
                  <img
                    {...imgAttrs(mediaUrl(b.url), '(min-width:760px) 760px, 100vw', 768)}
                    alt={b.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full"
                  />
                  {b.alt ? <figcaption className="mt-3 text-[13px] text-muted">{b.alt}</figcaption> : null}
                </figure>
              ) : (
                <p key={i}>{b.value}</p>
              )
            )}
          </div>
        </div>
      </section>

      {/* Фото и видео записи */}
      {galleryMedia.length > 0 ? (
        <section className="border-t border-line bg-paper py-14 md:py-20">
          <div className="mx-auto w-full max-w-[1600px] px-5 md:px-12">
            <PageKicker>{lang === 'ru' ? 'Фото и видео' : 'Photos & video'}</PageKicker>
            <div className="mt-8 columns-1 gap-5 sm:columns-2 lg:columns-3 [&>*]:mb-5">
              {galleryMedia.map((m, i) => {
                if (m.type === 'image') {
                  return (
                    <motion.button
                      key={`${m.url}-${i}`}
                      type="button"
                      onClick={() => openImage(m.url)}
                      className="group block w-full break-inside-avoid overflow-hidden bg-paper-soft"
                      {...reveal}
                    >
                      <img
                        {...imgAttrs(mediaUrl(m.url), '(min-width:1024px) 31vw, (min-width:640px) 46vw, 100vw', 640)}
                        alt={l(post.title)}
                        loading="lazy"
                        decoding="async"
                        className="h-auto w-full transition duration-700 group-hover:scale-[1.02]"
                      />
                    </motion.button>
                  );
                }
                if (m.type === 'video') {
                  return (
                    <motion.div key={`${m.url}-${i}`} className="break-inside-avoid bg-ink" {...reveal}>
                      <video src={mediaUrl(m.url)} controls playsInline preload="metadata" className="w-full" />
                    </motion.div>
                  );
                }
                const embed = toEmbedUrl(m.url);
                return embed ? (
                  <motion.div key={`${m.url}-${i}`} className="break-inside-avoid bg-ink" {...reveal}>
                    <iframe
                      src={embed}
                      title={`${l(post.title)} — ${lang === 'ru' ? 'видео' : 'video'} ${i + 1}`}
                      className="aspect-video w-full border-0"
                      loading="lazy"
                      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                      allowFullScreen
                    />
                  </motion.div>
                ) : (
                  <a
                    key={`${m.url}-${i}`}
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex aspect-video w-full break-inside-avoid items-center justify-center border border-line bg-paper-soft text-[11px] font-bold uppercase tracking-[0.16em] text-ink transition hover:border-ink"
                  >
                    {lang === 'ru' ? 'Смотреть видео ↗' : 'Watch video ↗'}
                  </a>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <div className="mx-auto flex w-full max-w-[1600px] px-5 pb-14 md:px-12">
        <ActionButton to="/blog" text={lang === 'ru' ? 'Все записи' : 'All posts'} />
      </div>

      {more.length > 0 ? (
        <section className="border-t border-line bg-paper py-16">
          <div className="mx-auto w-full max-w-[1600px] px-5 md:px-12">
            <h2 className="mb-10 font-heading text-[clamp(28px,4vw,56px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink">
              {lang === 'ru' ? 'Ещё в блоге' : 'More from the blog'}
            </h2>
            <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((p) => (
                <BlogCard key={p.id} post={p} lang={lang} />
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
