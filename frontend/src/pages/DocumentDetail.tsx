import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, ExternalLink } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import LegalDocument from '../components/LegalDocument';
import ActionButton from '../components/ActionButton';
import { SITE_URL } from '../components/Seo';
import { getDocument } from '../api/client';
import { pdfName } from './Documents';
import type { NormativeDoc } from '../types';

/* ============================================================ */
/* Страница документа: HTML-версия текста (шаблон правовых        */
/* страниц с оглавлением) + кнопки «Открыть» / «Скачать PDF».      */
/* ============================================================ */

export default function DocumentDetail() {
  const { slug = '' } = useParams();
  const { lang, tx } = useSite();
  const [doc, setDoc] = useState<NormativeDoc | null | undefined>(undefined);

  useEffect(() => {
    setDoc(undefined);
    getDocument(slug)
      .then(setDoc)
      .catch(() => setDoc(null));
  }, [slug]);

  if (doc === undefined || doc === null) {
    return (
      <section className="flex min-h-[60vh] flex-col items-start justify-center gap-6 bg-paper px-5 py-28 md:px-12">
        <p className="text-sm text-muted">{doc === null ? tx('docs_not_found') : tx('common_loading')}</p>
        {doc === null ? <ActionButton to="/documents" text={tx('docs_all')} /> : null}
      </section>
    );
  }

  const pick = (v: { ru: string; en: string }) => (lang === 'en' && v.en ? v.en : v.ru);
  const title = pick(doc.title);
  const body = (doc.content && pick(doc.content)) || '';
  const updated = [doc.date, doc.version ? `${tx('docs_version')} ${doc.version}` : ''].filter(Boolean).join(' · ');

  const actions = (
    <>
      {doc.file_url ? (
        <>
          <a
            href={doc.file_url}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-[11px] font-bold uppercase tracking-[0.14em] text-paper transition hover:bg-accent-deep"
          >
            {tx('docs_open')} PDF <ExternalLink size={14} aria-hidden />
          </a>
          <a
            href={doc.file_url}
            download={pdfName(doc)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink px-5 text-[11px] font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-ink hover:text-paper"
          >
            <Download size={14} aria-hidden /> {tx('docs_download')}
          </a>
        </>
      ) : null}
      <ActionButton to="/documents" text={tx('docs_all')} />
    </>
  );

  return (
    <LegalDocument
      title={title}
      body={body || (doc.file_url ? tx('docs_pdf_only') : '')}
      path={`documents/${doc.slug}`}
      lang={lang}
      kicker={pick(doc.type) || tx('docs_title')}
      updated={updated || undefined}
      noindex={false}
      description={pick(doc.description) || undefined}
      jsonLd={[
        {
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          name: doc.title.ru,
          description: doc.description.ru || undefined,
          inLanguage: 'ru-RU',
          version: doc.version || undefined,
          url: `${SITE_URL}/documents/${doc.slug}`,
          ...(doc.file_url ? { encoding: { '@type': 'MediaObject', contentUrl: doc.file_url, encodingFormat: 'application/pdf' } } : {}),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: tx('common_crumb_home'), item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: tx('docs_title'), item: `${SITE_URL}/documents` },
            { '@type': 'ListItem', position: 3, name: title, item: `${SITE_URL}/documents/${doc.slug}` },
          ],
        },
      ]}
      actions={actions}
    />
  );
}
