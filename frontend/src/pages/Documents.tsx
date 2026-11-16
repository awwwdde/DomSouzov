import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Download, ExternalLink } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { PageKicker } from '../components/PageKicker';
import Seo, { SITE_URL } from '../components/Seo';
import { RevealSection } from '../components/Reveal';
import { SkeletonCards } from '../components/Skeleton';
import { getDocuments } from '../api/client';
import type { NormativeDoc } from '../types';

/* ============================================================ */
/* «Нормативные документы»: сетка карточек 3 / 2 / 1. У каждого  */
/* документа — вид, формат (PDF / HTML), дата редакции, краткое   */
/* описание и кнопки «Открыть» (новая вкладка) / «Скачать PDF».    */
/* Документы и тексты — из админки.                              */
/* ============================================================ */

export const docHref = (d: NormativeDoc) => `/documents/${d.slug}`;
export const pdfName = (d: NormativeDoc) => `${d.slug}.pdf`;

export default function Documents() {
  const { lang, tx } = useSite();
  const [docs, setDocs] = useState<NormativeDoc[] | null>(null);

  useEffect(() => {
    getDocuments()
      .then(setDocs)
      .catch(() => setDocs([]));
  }, []);

  const pick = (v: { ru: string; en: string }) => (lang === 'en' && v.en ? v.en : v.ru);

  return (
    <>
      <Seo
        title={tx('docs_seo_title')}
        description={tx('docs_lead')}
        path="documents"
        lang={lang}
        keywords={['нормативные документы', 'лицензионное соглашение', 'использование материалов', 'Дом Союзов']}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: tx('docs_title'),
          url: `${SITE_URL}/documents`,
          hasPart: (docs ?? []).map((d) => ({
            '@type': 'CreativeWork',
            name: d.title.ru,
            url: `${SITE_URL}${docHref(d)}`,
          })),
        }}
      />
      <RevealSection className="border-b border-line bg-paper px-5 pb-14 pt-28 md:px-12 md:pb-16 md:pt-32">
        <PageKicker>{tx('docs_kicker')}</PageKicker>
        <h1 className="font-heading text-[clamp(44px,8vw,120px)] font-bold uppercase leading-[0.86] tracking-[0.04em] text-ink">
          {tx('docs_title')}
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-ink-soft md:text-lg">{tx('docs_lead')}</p>
      </RevealSection>

      <div className="bg-paper px-5 py-14 md:px-12 md:py-20">
        {docs === null ? (
          <SkeletonCards count={3} />
        ) : docs.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted">{tx('docs_empty')}</p>
        ) : (
          // Каждая карточка со своей рамкой: пустые ячейки последнего ряда
          // остаются цветом фона страницы, без серой заливки.
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
            {docs.map((d) => (
              <article key={d.slug} className="flex flex-col gap-5 border border-line bg-paper p-6 md:p-8">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em]">
                  {pick(d.type) ? <span className="text-accent">{pick(d.type)}</span> : null}
                  {d.file_url ? <span className="rounded-full border border-line px-2 py-0.5 text-ink-soft">PDF</span> : null}
                  {d.has_html ? <span className="rounded-full border border-line px-2 py-0.5 text-ink-soft">HTML</span> : null}
                </div>

                <h2 className="font-heading text-[clamp(22px,2.2vw,30px)] font-bold uppercase leading-[1.05] tracking-[0.02em] text-ink">
                  {pick(d.title)}
                </h2>

                {pick(d.description) ? (
                  <p className="text-[15px] leading-7 text-ink-soft">{pick(d.description)}</p>
                ) : null}

                {d.date || d.version ? (
                  <p className="inline-flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-accent">
                    <CalendarDays size={14} strokeWidth={1.8} aria-hidden />
                    {d.date ? <span>{tx('docs_updated')}: {d.date}</span> : null}
                    {d.version ? <span className="text-muted">· {tx('docs_version')} {d.version}</span> : null}
                  </p>
                ) : null}

                <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                  <a
                    href={d.file_url || docHref(d)}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-[11px] font-bold uppercase tracking-[0.14em] text-paper transition hover:bg-accent-deep"
                  >
                    {tx('docs_open')} <ExternalLink size={14} aria-hidden />
                  </a>
                  {d.file_url ? (
                    <a
                      href={d.file_url}
                      download={pdfName(d)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink px-5 text-[11px] font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-ink hover:text-paper"
                    >
                      <Download size={14} aria-hidden /> {tx('docs_download')}
                    </a>
                  ) : null}
                  {d.file_url && d.has_html ? (
                    <Link
                      to={docHref(d)}
                      className="text-[12px] font-semibold text-ink underline underline-offset-4 transition hover:text-accent"
                    >
                      {tx('docs_read_online')}
                    </Link>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
