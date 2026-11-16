import { useSite } from '../context/SiteContext';
import { PageKicker } from '../components/PageKicker';
import Seo from '../components/Seo';
import { RevealItem, RevealList, RevealSection } from '../components/Reveal';
import { getLucideIcon } from '../lib/lucideIcons';
import { DEFAULT_RULES, DEFAULT_SECTIONS, listItemsToSections, type RawRule } from '../lib/audience';

/* ============================================================ */
/* ЗРИТЕЛЯМ — официальные правила посещения Дома Союзов.        */
/* Всё редактируется в админке (Настройки → Зрителям): заголовки, */
/* карточки «Коротко о главном» (`audience_items`) и полный текст */
/* правил (`audience_sections`). Тексты по умолчанию — lib/audience. */
/* ============================================================ */

export default function Audience() {
  const { lang, tStrict, list, pickItem, tx } = useSite();
  const title = tx('audience_title');
  const rules = list<RawRule>('audience_items', DEFAULT_RULES);
  const savedSections = listItemsToSections(list('audience_sections', []));
  const sections = savedSections.length ? savedSections : DEFAULT_SECTIONS;
  // Тексту на английской версии без перевода — русский вариант, как и в остальных полях.
  const pick = (v: { ru: string; en: string }) => (lang === 'en' && v.en ? v.en : v.ru);
  const cardsTitle = tx('audience_cards_title');
  const rulesTitle = tx('audience_rules_title');
  const rulesLead =
    tx('audience_rules_lead');
  const lead =
    tStrict('audience_lead') ||
    (lang === 'ru'
      ? 'Правила посещения Дома Союзов: проход в здание, гардероб, поведение в залах. Главное — в карточках ниже, полный текст — в разделах.'
      : 'Rules of visiting the House of Unions: entry, cloakroom, conduct in the halls.');

  return (
    <div className="bg-paper">
      <Seo
        title={tx('audience_seo_title')}
        description={lead}
        path="audience"
        lang={lang}
      />

      {/* HERO */}
      <RevealSection className="border-b border-line px-5 pb-14 pt-28 md:px-12 md:pb-20 md:pt-32">
        <PageKicker>{tx('audience_kicker')}</PageKicker>
        <h1 className="font-heading text-[clamp(52px,9vw,140px)] font-bold uppercase leading-[0.86] tracking-[0.04em] text-ink">
          {title}
        </h1>
        {/* Подзаголовок — только если задан в админке (стандартный текст идёт лишь в SEO-описание). */}
        {tStrict('audience_lead') ? (
          <p className="mt-6 max-w-3xl text-base leading-7 text-ink-soft md:text-lg">{tStrict('audience_lead')}</p>
        ) : null}
      </RevealSection>

      {/* КОРОТКО О ГЛАВНОМ — карточки */}
      <RevealSection className="px-5 py-14 md:px-12 md:py-20">
        <h2 className="mb-10 font-heading text-[clamp(28px,4vw,56px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink">
          {cardsTitle}
        </h2>
        <RevealList className="grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {rules.map((r, i) => {
            const Icon = getLucideIcon(typeof r.icon === 'string' ? r.icon : undefined);
            const ruleTitle = pickItem(r, 'title');
            const ruleText = pickItem(r, 'desc');
            return (
              <RevealItem key={`${ruleTitle}-${i}`}>
                <div className="group flex h-full flex-col gap-4 bg-paper p-7 transition hover:bg-paper-soft">
                  <span className="grid h-12 w-12 place-items-center rounded-full border border-line text-accent transition group-hover:border-accent group-hover:bg-accent group-hover:text-paper">
                    <Icon size={22} strokeWidth={1.6} />
                  </span>
                  <h3 className="font-heading text-[clamp(17px,1.4vw,21px)] font-bold uppercase leading-[1.1] tracking-[0.02em] text-ink">
                    {ruleTitle}
                  </h3>
                  <p className="text-justify text-[14px] leading-6 text-ink-soft [hyphens:none] [text-align-last:start]">
                    {ruleText}
                  </p>
                </div>
              </RevealItem>
            );
          })}
        </RevealList>
      </RevealSection>

      {/* ПОЛНЫЕ ПРАВИЛА — раскрывающиеся секции */}
      <RevealSection className="border-t border-line px-5 py-14 md:px-12 md:py-20">
        <h2 className="mb-3 font-heading text-[clamp(28px,4vw,56px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink">
          {rulesTitle}
        </h2>
        <p className="mb-10 w-full text-justify text-[16px] leading-[1.75] text-ink-soft [text-align-last:start]">
          {rulesLead}
        </p>

        <div className="mx-auto max-w-[1000px] divide-y divide-line border-y border-line">
          {sections.map((section, idx) => (
            <details key={`${section.heading.ru}-${idx}`} className="group" open={idx === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-6 transition hover:text-accent">
                <span className="font-heading text-[clamp(20px,2.2vw,30px)] font-bold uppercase leading-[1.05] tracking-[0.02em] text-ink group-open:text-accent">
                  {pick(section.heading)}
                </span>
                <span
                  aria-hidden
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink transition group-open:rotate-45 group-open:border-accent group-open:text-accent"
                >
                  +
                </span>
              </summary>
              <div className="pb-8">
                <ul className="space-y-5">
                  {section.items.map((item, i) => (
                    <li key={`${item.n}-${i}`} className="grid gap-2 md:grid-cols-[64px_1fr] md:gap-5">
                      <span className="font-mono text-[13px] font-bold tabular-nums text-accent">{item.n}</span>
                      <p className="text-justify text-[16px] leading-[1.75] text-ink-soft [text-align-last:start]">{pick(item.text)}</p>
                    </li>
                  ))}
                </ul>
                {section.note ? (
                  <div className="mt-6 border-l-2 border-accent bg-paper-soft px-5 py-4 text-[14px] leading-6 text-ink">
                    {pick(section.note)}
                  </div>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      </RevealSection>
    </div>
  );
}
