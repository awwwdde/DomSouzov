import { useSite } from '../context/SiteContext';
import { motion } from 'framer-motion';
import type { Partner } from '../types';
import { RevealItem, RevealList } from './Reveal';
import { Section } from './Section';
import { useReducedMotionActive } from '../lib/motion';
import { imgAttrs } from '../lib/img';

type Props = {
  partners: Partner[];
  lang: 'ru' | 'en';
};

export default function PartnersSection({ partners, lang }: Props) {
  const { tx } = useSite();
  const reduced = useReducedMotionActive();
  const l = (obj: { ru: string; en: string }) => obj[lang] || obj.ru;

  const rows = [...partners]
    .filter((p) => p.is_active !== false)
    .sort((a, b) => a.sort_order - b.sort_order);

  if (rows.length === 0) return null;

  return (
    <Section tone="paper" spacing="md" className="border-t border-line">
      <div className="mb-12 md:mb-16">
        <h2 className="font-heading text-[clamp(36px,4.5vw,72px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink">
          {tx('home_partners_title')}
        </h2>
      </div>

      {/* Ряд логотипов одной высоты: ширина у каждого своя (по пропорциям файла),
          поэтому не сетка с равными ячейками, а flex с переносом. В равных ячейках
          вытянутые лого (напр. 15:1) ужимались по ширине и становились крошечными. */}
      <RevealList className="flex flex-wrap items-center gap-x-12 gap-y-10 md:gap-x-16 md:gap-y-12">
        {rows.map((p) => (
          <RevealItem key={p.id} y={12} className="will-change-transform">
            <PartnerItem partner={p} label={l(p.name)} reduced={reduced} />
          </RevealItem>
        ))}
      </RevealList>
    </Section>
  );
}

/* ----------------------------------------------------------------- */
/* PartnerItem — голый логотип без карточки.                          */
/* При наведении лого становится контрастным; клик ведёт на сайт.    */
/* ----------------------------------------------------------------- */
function PartnerItem({
  partner,
  label,
  reduced,
}: {
  partner: Partner;
  label: string;
  reduced: boolean;
}) {
  const href = partner.url?.trim();

  const logo = (
    <div className="flex h-12 items-center md:h-14">
      {partner.logo ? (
        <motion.img
          {...imgAttrs(partner.logo, '320px', 640)}
          alt={label}
          // Одна высота у всех логотипов, ширина — по пропорциям (с потолком,
          // чтобы очень вытянутое лого не растягивалось на пол-экрана).
          className="h-full w-auto max-w-[260px] object-contain md:max-w-[320px]"
          loading="lazy"
          initial={false}
          animate={{ opacity: reduced ? 1 : 0.92 }}
          whileHover={reduced ? undefined : { opacity: 1, scale: 1.03 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : (
        <span className="font-heading text-[clamp(16px,1.4vw,22px)] font-bold uppercase tracking-[0.06em] text-ink">
          {label}
        </span>
      )}
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="block cursor-pointer"
        aria-label={label}
        title={label}
      >
        {logo}
      </a>
    );
  }
  return logo;
}
