import { Link } from 'react-router-dom';
import { Camera, PlayCircle } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { PageKicker } from '../components/PageKicker';
import Seo from '../components/Seo';
import { RevealSection } from '../components/Reveal';
import { SkeletonCards } from '../components/Skeleton';
import { useReducedMotionActive } from '../lib/motion';
import { imgAttrs } from '../lib/img';
import type { BlogPost, Lang } from '../types';

/* ============================================================ */
/* Блог: первая запись — крупная карточка во всю ширину, далее  */
/* сетка 3 / 2 / 1 в стиле карточек новостей. Записи — из        */
/* админки (текст, фото, видео).                                 */
/* ============================================================ */

const RU_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatBlogDate(post: BlogPost, lang: Lang): string {
  if (!post.created_at) return '';
  const d = new Date(post.created_at);
  if (Number.isNaN(d.getTime())) return '';
  return lang === 'ru'
    ? `${d.getDate()} ${RU_MONTHS[d.getMonth()]} ${d.getFullYear()}`
    : `${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** Обложка записи: своя или первое фото из медиа. */
export function blogCover(post: BlogPost): string | null {
  return post.image || post.media.find((m) => m.type === 'image')?.url || null;
}

/** Плашка «12 фото · 2 видео» поверх обложки. */
function MediaBadge({ post, lang }: { post: BlogPost; lang: Lang }) {
  const photos = post.media.filter((m) => m.type === 'image').length;
  const videos = post.media.filter((m) => m.type !== 'image').length;
  if (!photos && !videos) return null;
  return (
    <span className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-3 bg-ink/85 px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-paper backdrop-blur-sm">
      {photos ? (
        <span className="inline-flex items-center gap-1.5">
          <Camera size={12} strokeWidth={1.8} /> {photos}
        </span>
      ) : null}
      {videos ? (
        <span className="inline-flex items-center gap-1.5">
          <PlayCircle size={12} strokeWidth={1.8} /> {videos} {lang === 'ru' ? 'видео' : videos > 1 ? 'videos' : 'video'}
        </span>
      ) : null}
    </span>
  );
}

function MetaRow({ post, lang }: { post: BlogPost; lang: Lang }) {
  const tag = post.tag[lang] || post.tag.ru;
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-3">
      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-ink-soft">
        {tag || (lang === 'ru' ? 'Блог' : 'Blog')}
      </span>
      <time
        className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] tabular-nums text-ink-soft"
        dateTime={post.created_at ?? undefined}
      >
        {formatBlogDate(post, lang)}
      </time>
    </div>
  );
}

export function BlogCard({ post, lang }: { post: BlogPost; lang: Lang }) {
  const reduced = useReducedMotionActive();
  const title = post.title[lang] || post.title.ru;
  const excerpt = post.excerpt[lang] || post.excerpt.ru;
  const cover = blogCover(post);

  return (
    <Link
      to={`/blog/${post.id}`}
      className="group flex flex-col"
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 480px' }}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-paper-soft">
        {cover ? (
          <img
            {...imgAttrs(cover, '(min-width:1024px) 31vw, (min-width:640px) 46vw, 100vw', 640)}
            alt={title}
            loading="lazy"
            decoding="async"
            className={`h-full w-full object-cover ${reduced ? '' : 'transition-transform duration-[700ms] ease-ds group-hover:scale-[1.04]'}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-6 text-center font-heading text-lg font-bold uppercase tracking-wider text-muted">
            {title}
          </div>
        )}
        <MediaBadge post={post} lang={lang} />
      </div>
      <div className="mt-5">
        <MetaRow post={post} lang={lang} />
      </div>
      <h2 className="mt-4 line-clamp-3 font-heading text-[clamp(17px,1.25vw,21px)] font-bold uppercase leading-[1.2] tracking-[0.02em] text-ink transition group-hover:text-accent">
        {title}
      </h2>
      {excerpt ? <p className="mt-3 line-clamp-3 text-sm leading-6 text-ink-soft">{excerpt}</p> : null}
    </Link>
  );
}

function FeaturedCard({ post, lang }: { post: BlogPost; lang: Lang }) {
  const reduced = useReducedMotionActive();
  const title = post.title[lang] || post.title.ru;
  const excerpt = post.excerpt[lang] || post.excerpt.ru;
  const cover = blogCover(post);

  return (
    <Link
      to={`/blog/${post.id}`}
      className="group grid gap-8 border-b border-line pb-14 pt-12 md:grid-cols-[1.35fr_1fr] md:items-end md:gap-12"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-paper-soft">
        {cover ? (
          <img
            {...imgAttrs(cover, '(min-width:768px) 58vw, 100vw', 1024)}
            alt={title}
            decoding="async"
            className={`h-full w-full object-cover ${reduced ? '' : 'transition-transform duration-[900ms] ease-ds group-hover:scale-[1.03]'}`}
          />
        ) : null}
        <MediaBadge post={post} lang={lang} />
      </div>
      <div className="flex flex-col">
        <MetaRow post={post} lang={lang} />
        <h2 className="mt-6 font-heading text-[clamp(28px,3.4vw,52px)] font-bold uppercase leading-[0.98] tracking-[0.02em] text-ink transition group-hover:text-accent">
          {title}
        </h2>
        {excerpt ? <p className="mt-5 line-clamp-5 text-base leading-7 text-ink-soft">{excerpt}</p> : null}
        <span className="mt-8 inline-flex items-center gap-2 self-start border-b border-ink pb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-ink">
          {lang === 'ru' ? 'Читать' : 'Read'} →
        </span>
      </div>
    </Link>
  );
}

export default function Blog() {
  const { lang, content, t: tr, loading } = useSite();
  const posts = content?.blog ?? [];
  const heroTitle = tr('blog_title') || (lang === 'ru' ? 'Блог' : 'Blog');
  const heroLead = tr('blog_lead') || (lang === 'ru'
    ? 'Истории Дома Союзов: закулисье, люди, архитектура — в текстах, фотографиях и видео.'
    : 'Stories of the House of Unions: backstage, people and architecture in words, photos and video.');

  const [featured, ...rest] = posts;

  return (
    <>
      <Seo
        title={`${heroTitle} — Дом Союзов`}
        description={heroLead}
        path="blog"
        lang={lang}
        keywords={['блог', 'истории', 'фото', 'видео', 'Дом Союзов']}
      />
      <RevealSection className="border-b border-line bg-paper px-5 pb-14 pt-28 md:px-12 md:pb-16 md:pt-32">
        <PageKicker>{lang === 'ru' ? 'Главная · Блог' : 'Home · Blog'}</PageKicker>
        <h1 className="font-heading text-[clamp(52px,9vw,140px)] font-bold uppercase leading-[0.86] tracking-[0.04em] text-ink">
          {heroTitle}
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-ink-soft md:text-lg">{heroLead}</p>
      </RevealSection>

      <div className="bg-paper px-5 pb-20 md:px-12">
        {loading && posts.length === 0 ? (
          <SkeletonCards count={3} />
        ) : !featured ? (
          <p className="py-16 text-center text-sm text-muted">
            {lang === 'ru' ? 'Записей пока нет.' : 'No posts yet.'}
          </p>
        ) : (
          <>
            <FeaturedCard post={featured} lang={lang} />
            {rest.length > 0 ? (
              <div className="grid grid-cols-1 gap-x-8 gap-y-14 pt-14 sm:grid-cols-2 lg:grid-cols-3">
                {rest.map((p) => (
                  <BlogCard key={p.id} post={p} lang={lang} />
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
