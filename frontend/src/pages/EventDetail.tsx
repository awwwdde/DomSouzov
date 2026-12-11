import { useParams, Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import type { Event } from '../types';
import { getEvent } from '../api/client';
import { PageKicker } from '../components/PageKicker';
import Seo, { SITE_NAME, SITE_URL } from '../components/Seo';
import ActionButton from '../components/ActionButton';
import { eventOccurrences, formatDayMonthFromEvent } from '../lib/eventDates';
import { eventTagList } from '../lib/categories';
import TicketButton, { hasTicket } from '../components/TicketButton';
import { parseContentBlocks, firstTextBlock } from '../lib/richText';
import { imgAttrs } from '../lib/img';

function mediaUrl(path: string) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('/')) return path;
  return `/${path}`;
}

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const { lang, content, tx } = useSite();
  const [event, setEvent] = useState<Event | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    // Из общего кэша показываем сразу (он без описания), полное — догружаем.
    const fromCache = content?.events.find((e) => e.id === Number(id));
    if (fromCache) setEvent(fromCache);
    if (!fromCache || fromCache.full === false) {
      getEvent(Number(id)).then((e) => alive && setEvent(e)).catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [id, content]);

  const l = (obj: { ru: string; en: string }) => obj[lang] || obj.ru;

  if (!event) {
    return (
      <div className="px-5 pt-28 text-sm text-muted md:px-12 md:pt-32">
        {tx('common_loading')}
      </div>
    );
  }

  const dayHeader = formatDayMonthFromEvent(event, lang);
  const descBlocks = parseContentBlocks(l(event.description));

  // Похожие события — лента ВСЕХ будущих мероприятий (content.events уже без
  // прошедших): сначала с общим тегом, затем остальные, внутри — по дате.
  const related = (() => {
    const myTags = new Set(eventTagList(event).map((x) => x.ru));
    const firstDate = (e: Event) => eventOccurrences(e, 'ru')[0]?.date.getTime() ?? Infinity;
    const others = (content?.events ?? [])
      .filter((e) => e.id !== event.id)
      .sort((a, b) => firstDate(a) - firstDate(b));
    const isSimilar = (e: Event) => eventTagList(e).some((x) => myTags.has(x.ru));
    return [...others.filter(isSimilar), ...others.filter((e) => !isSimilar(e))];
  })();

  const seoDesc =
    firstTextBlock(descBlocks).slice(0, 220) ||
    (lang === 'ru'
      ? `${l(event.title)} — ${l(event.date)}, ${l(event.hall)}. ${SITE_NAME}, Москва.`
      : `${l(event.title)} — ${l(event.date)}, ${l(event.hall)}. ${SITE_NAME}, Moscow.`);
  const seoImage = event.image ? mediaUrl(event.image) : undefined;

  return (
    <>
      <Seo
        title={`${l(event.title)} — ${l(event.date)} · ${SITE_NAME}`}
        description={seoDesc}
        path={`events/${event.id}`}
        image={seoImage}
        type="event"
        lang={lang}
        keywords={[l(event.tag), l(event.hall), l(event.title), 'афиша', 'купить билет', 'концерт Москва']}
        articleTags={[l(event.tag), l(event.hall)]}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'Event',
            name: l(event.title),
            startDate: l(event.date),
            ...(event.dates && event.dates.length > 1
              ? { endDate: lang === 'ru' ? event.dates[event.dates.length - 1].date : event.dates[event.dates.length - 1].date_en }
              : {}),
            eventStatus: 'https://schema.org/EventScheduled',
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            description: seoDesc,
            image: seoImage ? (seoImage.startsWith('http') ? seoImage : `${SITE_URL}${seoImage}`) : undefined,
            location: {
              '@type': 'Place',
              name: `${SITE_NAME}, ${l(event.hall)}`,
              address: {
                '@type': 'PostalAddress',
                streetAddress: 'Большая Дмитровка, 1',
                addressLocality: 'Москва',
                postalCode: '125009',
                addressCountry: 'RU',
              },
              geo: { '@type': 'GeoCoordinates', latitude: '55.7596', longitude: '37.6156' },
            },
            organizer: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
            performer: { '@type': 'Organization', name: SITE_NAME },
            ...(hasTicket(event)
              ? {
                  offers: {
                    '@type': 'Offer',
                    url: event.ticket_widget ? `${SITE_URL}/events/${event.id}` : event.ticket_url,
                    availability: 'https://schema.org/InStock',
                  },
                }
              : {}),
            url: `${SITE_URL}/events/${event.id}`,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: tx('common_crumb_home'), item: SITE_URL },
              { '@type': 'ListItem', position: 2, name: tx('events_title'), item: `${SITE_URL}/events` },
              { '@type': 'ListItem', position: 3, name: l(event.title), item: `${SITE_URL}/events/${event.id}` },
            ],
          },
        ]}
      />
      {/* Отступы задаём ВНУТРИ центрированного контейнера max-w-[1600px], а не
          на секции: иначе на экранах шире 1600px левый край заголовка и текста
          не совпадал с краем фото ниже (у той секции max-w и padding на одном
          элементе). Разъезд был ровно на величину padding — 48px. */}
      <header className="border-b border-line bg-paper pb-10 pt-28 md:pb-14 md:pt-32">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-5 md:flex-row md:items-start md:justify-between md:px-12">
          <div className="min-w-0 flex-1">
            <PageKicker>
              <Link to="/">{tx('common_crumb_home')}</Link>
              {' · '}
              <Link to="/events">{tx('events_title')}</Link>
              {' · '}
              <span>{l(event.tag)}</span>
            </PageKicker>
            <h1 className="font-heading text-[clamp(44px,7vw,104px)] font-bold uppercase leading-[0.9] tracking-[0.03em] text-ink">
              {l(event.title)}
            </h1>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
              {tx('event_label_date')}
            </div>
            <div className="mt-2 font-heading text-[clamp(22px,3vw,36px)] font-bold tabular-nums text-ink">{dayHeader}</div>
          </div>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-[1600px] gap-10 px-5 py-12 md:px-12 lg:grid-cols-[1.6fr_320px] lg:items-start lg:gap-12">
        {/* Фото — во всю ширину колонки, пропорционально, без обрезки */}
        <div className="w-full">
          {event.image ? (
            <img
              {...imgAttrs(mediaUrl(event.image), '(min-width:1024px) 55vw, 100vw', 1024)}
              alt={l(event.title)}
              loading="lazy"
              decoding="async"
              className="h-auto w-full"
            />
          ) : (
            <div className="flex aspect-[16/9] items-center justify-center bg-paper-soft p-6 text-center font-heading text-2xl font-bold uppercase tracking-[0.04em] text-muted">
              {l(event.title)}
            </div>
          )}
        </div>

        <aside className="flex flex-col justify-center gap-6 border-t border-line pt-8 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <dl className="grid gap-4 text-sm">
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {event.dates && event.dates.length > 1
                  ? tx('event_label_schedule')
                  : tx('event_label_when')}
              </dt>
              {event.dates && event.dates.length > 1 ? (
                (() => {
                  // Уникальные даты по порядку + их наборы времён.
                  const groups: { date: string; times: string[] }[] = [];
                  event.dates.forEach((o) => {
                    const d = lang === 'ru' ? o.date : (o.date_en || o.date);
                    const g = groups.find((x) => x.date === d);
                    if (g) { if (!g.times.includes(o.time)) g.times.push(o.time); }
                    else groups.push({ date: d, times: [o.time] });
                  });
                  // Одинаковый ли набор времён у всех дней.
                  const sig = (t: string[]) => [...t].sort().join(',');
                  const uniform = groups.every((g) => sig(g.times) === sig(groups[0].times));

                  // Кубик даты: «25 ДЕК 2026» → день + месяц.
                  const Tile = ({ date }: { date: string }) => {
                    const m = date.match(/(\d{1,2})\s+(\S+)/);
                    return (
                      <div className="flex min-w-[54px] flex-col items-center justify-center rounded-lg bg-accent px-2 py-2 text-paper">
                        <span className="text-[16px] font-bold leading-none tabular-nums">{m ? m[1] : date}</span>
                        {m ? <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-paper/85">{m[2]}</span> : null}
                      </div>
                    );
                  };
                  const Tiles = ({ dates }: { dates: string[] }) => (
                    <div className="flex flex-wrap gap-1.5">
                      {dates.map((d, i) => <Tile key={`${d}-${i}`} date={d} />)}
                    </div>
                  );
                  const Chips = ({ times }: { times: string[] }) => (
                    <div className="flex flex-wrap gap-1.5">
                      {times.map((tm, j) => (
                        <span key={`${tm}-${j}`} className="rounded-full border border-line px-2.5 py-1 text-[12px] font-semibold tabular-nums text-ink">
                          {tm}
                        </span>
                      ))}
                    </div>
                  );

                  if (uniform) {
                    return (
                      <dd className="mt-2 grid gap-3 text-ink-soft">
                        <Tiles dates={groups.map((g) => g.date)} />
                        <Chips times={groups[0].times} />
                      </dd>
                    );
                  }

                  // Времена различаются — группируем даты по одинаковому набору времён.
                  const bySig: { s: string; dates: string[]; times: string[] }[] = [];
                  groups.forEach((g) => {
                    const s = sig(g.times);
                    const b = bySig.find((x) => x.s === s);
                    if (b) b.dates.push(g.date);
                    else bySig.push({ s, dates: [g.date], times: g.times });
                  });
                  return (
                    <dd className="mt-2 grid gap-4 text-ink-soft">
                      {bySig.map((b, i) => (
                        <div key={b.s || i} className="grid gap-2 border-b border-line/60 pb-4 last:border-0 last:pb-0">
                          <Tiles dates={b.dates} />
                          <Chips times={b.times} />
                        </div>
                      ))}
                    </dd>
                  );
                })()
              ) : (
                <dd className="mt-1 text-ink-soft">
                  {l(event.date)} · {l(event.weekday)} · {event.time}
                </dd>
              )}
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {tx('event_label_hall')}
              </dt>
              <dd className="mt-1 text-ink-soft">{l(event.hall)}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {tx('event_label_category')}
              </dt>
              <dd className="mt-1 text-ink-soft">{eventTagList(event).map((x) => l(x)).join(' · ')}</dd>
            </div>
            {event.age_rating ? (
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                  {tx('event_label_age')}
                </dt>
                <dd className="mt-1 text-ink-soft">{event.age_rating}</dd>
              </div>
            ) : null}
            {event.duration_minutes ? (
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                  {tx('event_label_duration')}
                </dt>
                <dd className="mt-1 text-ink-soft">{formatDuration(event.duration_minutes, lang)}</dd>
              </div>
            ) : null}
          </dl>
          <TicketButton
            event={event}
            lang={lang}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-accent px-6 py-3 text-[11px] font-bold uppercase tracking-[0.16em] text-paper transition hover:bg-accent-deep"
          >
            {tx('common_buy_ticket')} →
          </TicketButton>
          <ActionButton to="/events" text={tx('event_all')} className="w-full" />
        </aside>
      </section>

      {/* Описание программы — читаемая колонка, изображения аккуратно вписаны */}
      {descBlocks.length > 0 ? (
        <section className="border-t border-line py-14 md:py-20">
          <div className="mx-auto w-full max-w-[1600px] px-5 md:px-12">
            <PageKicker>{tx('event_about')}</PageKicker>
            {/* Выключка по ширине — как в новостях: ровный правый край,
                без переносов, последняя строка выравнивается влево.
                Ширина — по контейнеру страницы (без узкой колонки в 900px):
                иначе текст «уезжал» влево и не совпадал с краем фото выше. */}
            <div
              lang={lang}
              className="mt-8 space-y-6 text-justify text-[17px] leading-[1.8] text-ink-soft [hyphens:none] [text-align-last:start]"
            >
              {descBlocks.map((b, i) =>
                b.type === 'image' ? (
                  <figure key={i} className="my-9">
                    <img
                      {...imgAttrs(mediaUrl(b.url), '(min-width:560px) 560px, 100vw', 640)}
                      alt={b.alt}
                      loading="lazy"
                      decoding="async"
                      className="mx-auto h-auto w-full max-w-[560px] rounded-lg"
                    />
                    {b.alt ? (
                      <figcaption className="mt-3 text-center text-[13px] text-muted">{b.alt}</figcaption>
                    ) : null}
                  </figure>
                ) : (
                  <p key={i}>{b.value}</p>
                )
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* Похожие события — горизонтальная лента будущих мероприятий */}
      {related.length > 0 ? <RelatedStrip events={related} lang={lang} /> : null}

      {/* Липкая панель покупки (мобайл) */}
      {hasTicket(event) ? (
        <div className="sticky bottom-0 z-40 flex items-center justify-between gap-3 border-t border-line bg-paper-soft/95 px-5 py-3 backdrop-blur-sm md:hidden">
          <div className="min-w-0 truncate text-[11px] font-bold uppercase tracking-[0.12em] text-ink">
            {l(event.title)}
          </div>
          <TicketButton
            event={event}
            lang={lang}
            className="shrink-0 rounded-full bg-accent px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-paper transition hover:bg-accent-deep"
          />
        </div>
      ) : null}
    </>
  );
}

function formatDuration(totalMinutes: number, lang: 'ru' | 'en'): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return [
    hours ? `${hours} ${lang === 'ru' ? 'ч' : 'h'}` : '',
    minutes ? `${minutes} ${lang === 'ru' ? 'мин' : 'min'}` : '',
  ].filter(Boolean).join(' ');
}

/** Лента «Похожие события»: листается вправо-влево (свайп, тачпад, стрелки). */
function RelatedStrip({ events, lang }: { events: Event[]; lang: 'ru' | 'en' }) {
  const { tx } = useSite();
  const trackRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const l = (obj: { ru: string; en: string }) => obj[lang] || obj.ru;

  const updateEdges = () => {
    const el = trackRef.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };

  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [events]);

  // Листаем почти на ширину видимой части — scroll-snap доводит до края карточки.
  const scrollBy = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };

  const arrow =
    'inline-flex h-11 w-11 items-center justify-center border border-line bg-white text-ink transition hover:border-ink disabled:cursor-default disabled:opacity-30 disabled:hover:border-line';

  return (
    <section className="border-t border-line bg-paper py-16">
      <div className="mx-auto w-full max-w-[1600px] px-5 md:px-12">
        <div className="mb-10 flex items-end justify-between gap-4">
          <h2 className="font-heading text-[clamp(28px,4vw,56px)] font-bold uppercase leading-[0.95] tracking-[0.02em] text-ink">
            {tx('event_related')}
          </h2>
          {!(edges.start && edges.end) ? (
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                className={arrow}
                onClick={() => scrollBy(-1)}
                disabled={edges.start}
                aria-label={lang === 'ru' ? 'Назад' : 'Previous'}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className={arrow}
                onClick={() => scrollBy(1)}
                disabled={edges.end}
                aria-label={lang === 'ru' ? 'Вперёд' : 'Next'}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : null}
        </div>
        <div
          ref={trackRef}
          onScroll={updateEdges}
          className="flex snap-x snap-mandatory gap-6 overflow-x-auto [scrollbar-width:none] md:gap-8 [&::-webkit-scrollbar]:hidden"
        >
          {events.map((ev) => (
            <Link
              key={ev.id}
              to={`/events/${ev.id}`}
              draggable={false}
              className="group flex w-[78%] shrink-0 snap-start flex-col sm:w-[46%] lg:w-[calc((100%-4rem)/3)]"
            >
              <div className="aspect-[3/2] w-full overflow-hidden bg-paper-soft">
                {ev.image ? (
                  <img
                    {...imgAttrs(mediaUrl(ev.image), '(min-width:1024px) 31vw, (min-width:640px) 46vw, 78vw', 640)}
                    alt={l(ev.title)}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-4 text-center font-heading text-sm font-bold uppercase tracking-wider text-muted">
                    {l(ev.title)}
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-baseline justify-between gap-3 border-b border-ink pb-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-ink-soft">
                <span>{l(ev.tag)}</span>
                <span className="tabular-nums">{formatDayMonthFromEvent(ev, lang)}</span>
              </div>
              <h3 className="mt-3 line-clamp-3 font-heading text-lg font-bold uppercase leading-[1.1] tracking-[0.02em] text-ink transition group-hover:text-accent">
                {l(ev.title)}
              </h3>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
