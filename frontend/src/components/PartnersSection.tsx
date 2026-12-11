import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useSite } from '../context/SiteContext';
import type { Lang, Partner } from '../types';
import { Section } from './Section';
import { useReducedMotionActive } from '../lib/motion';
import { imgAttrs } from '../lib/img';

type Props = {
  partners: Partner[];
  lang: Lang;
  showRoles?: boolean;
};

const SCROLL_SPEED = 32; // px/s

export default function PartnersSection({ partners, lang, showRoles = false }: Props) {
  const { tx } = useSite();
  const rows = partners
    .filter((partner) => partner.is_active !== false)
    .sort((a, b) => a.sort_order - b.sort_order);

  if (!rows.length) return null;

  return (
    <Section tone="paper" spacing="md" className="border-t border-line">
      <h2 className="mb-10 font-heading text-[clamp(36px,4.5vw,72px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink md:mb-14">
        {tx(showRoles ? 'organizers_partners_title' : 'home_partners_title')}
      </h2>
      {showRoles || rows.length === 1 ? (
        <ul className="flex flex-wrap gap-6">
          {rows.map((partner) => (
            <PartnerItem key={partner.id} partner={partner} lang={lang} showRole={showRoles} />
          ))}
        </ul>
      ) : (
        <PartnerCarousel partners={rows} lang={lang} />
      )}
    </Section>
  );
}

function PartnerCarousel({ partners, lang }: { partners: Partner[]; lang: Lang }) {
  const reduced = useReducedMotionActive();
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const originalRef = useRef<HTMLUListElement>(null);
  const offset = useRef(0);
  const period = useRef(0);
  const hovering = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number; offset: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [copyCount, setCopyCount] = useState(1);
  const [visible, setVisible] = useState(false);

  function moveTo(px: number) {
    if (period.current <= 0 || !trackRef.current) return;
    offset.current = ((px % period.current) + period.current) % period.current;
    trackRef.current.style.transform = `translateX(${-offset.current}px)`;
  }

  useEffect(() => {
    const viewport = viewportRef.current!;
    const original = originalRef.current!;
    const measure = () => {
      period.current = original.offsetWidth;
      if (!period.current) return;
      setCopyCount(Math.ceil(viewport.clientWidth / period.current));
      moveTo(offset.current);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(viewport);
    resize.observe(original);
    measure();
    const intersection = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    intersection.observe(viewport);
    return () => {
      resize.disconnect();
      intersection.disconnect();
    };
  }, []);

  useEffect(() => {
    if (reduced || !visible) return;
    let frame = 0;
    let last = 0;
    const animate = (now: number) => {
      if (last && !hovering.current && !drag.current && !viewportRef.current?.contains(document.activeElement)) {
        moveTo(offset.current + Math.min(now - last, 32) * SCROLL_SPEED / 1000);
      }
      last = now;
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [reduced, visible]);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, offset: offset.current, moved: false };
  };

  const dragTrack = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    const dx = event.clientX - current.x;
    if (!current.moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - current.y)) return;
      current.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    moveTo(current.offset - dx);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === drag.current?.id) drag.current = null;
  };

  return (
    <div
      ref={viewportRef}
      className="cursor-grab select-none overflow-clip [touch-action:pan-y_pinch-zoom] active:cursor-grabbing"
      onPointerEnter={(event) => { hovering.current = event.pointerType === 'mouse'; }}
      onPointerLeave={(event) => {
        hovering.current = false;
        if (!drag.current?.moved) endDrag(event);
      }}
      onPointerDown={startDrag}
      onPointerMove={dragTrack}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) endDrag(event);
      }}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onFocusCapture={(event) => {
        const item = event.target.closest('li');
        if (!item || !originalRef.current?.contains(item) || !event.target.matches(':focus-visible')) return;
        const { left, right } = event.currentTarget.getBoundingClientRect();
        const itemRect = item.getBoundingClientRect();
        if (itemRect.left < left || itemRect.right > right) moveTo(item.offsetLeft);
      }}
    >
      <div ref={trackRef} className="flex w-max">
        {Array.from({ length: copyCount + 1 }, (_, copy) => (
          <ul
            key={copy}
            ref={copy === 0 ? originalRef : undefined}
            aria-hidden={copy > 0 || undefined}
            className="relative flex shrink-0 gap-6 pr-6"
          >
            {partners.map((partner) => (
              <PartnerItem key={partner.id} partner={partner} lang={lang} copy={copy > 0} />
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

function PartnerItem({ partner, lang, showRole, copy }: {
  partner: Partner;
  lang: Lang;
  showRole?: boolean;
  copy?: boolean;
}) {
  const name = partner.name[lang] || partner.name.ru;
  const role = partner.role?.[lang] || partner.role?.ru || partner.role?.en;
  const href = partner.url?.trim();
  const logoSrc = partner.logo?.replace(
    /^(\/uploads\/[^?#]+\.(?:png|webp))(\?[^#]*)?(#.*)?$/i,
    (_, path, query, hash) => `${path}${query ? `${query}&` : '?'}trim=alpha${hash ?? ''}`,
  );
  const logo = logoSrc ? (
    <img
      {...imgAttrs(logoSrc, '(min-width: 768px) 240px, 192px', 480)}
      alt={name}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="h-full w-full object-contain"
    />
  ) : (
    <span className="font-heading text-lg font-bold uppercase leading-tight">{name}</span>
  );
  const cell = 'flex h-24 w-full items-center justify-center px-2 py-3 text-center md:h-28';

  return (
    <li className="w-[208px] shrink-0 text-center md:w-[256px]">
      {href && /^https?:\/\//i.test(href) ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={name}
          draggable={false}
          tabIndex={copy ? -1 : undefined}
          className={`${cell} cursor-inherit transition-opacity hover:opacity-70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`}
        >
          {logo}
        </a>
      ) : (
        <div className={cell}>{logo}</div>
      )}
      {showRole && role ? <p className="px-2 pt-1 text-sm text-ink-soft">{role}</p> : null}
    </li>
  );
}
