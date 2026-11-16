import { useSite } from '../context/SiteContext';
import { PageKicker } from '../components/PageKicker';
import Seo from '../components/Seo';
import { RevealSection } from '../components/Reveal';
import NewsStripList from '../components/NewsStripList';
import { SkeletonCards } from '../components/Skeleton';
import { formatNewsShortDate } from '../lib/newsDates';

export default function News() {
  const { lang, content, t: tr, loading, tx } = useSite();
  const news = content?.news ?? [];
  const heroTitle = tx('news_title');
  const heroLead = tx('news_lead');

  return (
    <>
      <Seo title={`${heroTitle} — Дом Союзов`} description={heroLead} path="news" lang={lang} keywords={['новости', 'анонсы', 'пресс-релизы', 'афиша Москва']} />
      <RevealSection className="border-b border-line bg-paper px-5 pb-14 pt-28 md:px-12 md:pb-16 md:pt-32">
        <PageKicker>{tx('news_kicker')}</PageKicker>
        <h1 className="font-heading text-[clamp(52px,9vw,140px)] font-bold uppercase leading-[0.86] tracking-[0.04em] text-ink">
          {heroTitle}
        </h1>
      </RevealSection>

      <div className="bg-paper px-5 pb-20 md:px-12">
        {loading && news.length === 0 ? (
          <SkeletonCards count={4} />
        ) : (
          <NewsStripList
            articles={news}
            lang={lang}
            getDayMonth={(a) => formatNewsShortDate(a, lang)}
          />
        )}
      </div>
    </>
  );
}
