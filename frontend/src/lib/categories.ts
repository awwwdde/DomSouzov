import { useEffect, useState } from 'react';
import { adminApi } from '../api/client';
import type { BilingualString, Event } from '../types';

/** Теги мероприятий и новостей. Список редактируется в админке
 *  («Настройки → Теги»): хранится JSON-списком в настройке `event_tags`.
 *  Здесь — разбор этого списка и запасной набор, если настройка пуста. */

export interface Category {
  ru: string;
  en: string;
}

/** Тег: название + подпись кнопки в фильтре афиши (пусто → не в фильтре). */
export interface Tag {
  name: Category;
  filter: Category;
}

export const TAGS_SETTING_KEY = 'event_tags';

const t = (ru: string, en: string, fru = '', fen = ''): Tag => ({
  name: { ru, en },
  filter: { ru: fru, en: fen },
});

/** Запасной список — совпадает с тем, что бэкенд кладёт в настройки при первом запуске. */
export const DEFAULT_TAGS: Tag[] = [
  t('Концерт', 'Concert', 'Концерты', 'Concerts'),
  t('Гала-концерт', 'Gala concert'),
  t('Бал', 'Ball', 'Балы', 'Balls'),
  t('Форум', 'Forum', 'Форумы', 'Forums'),
  t('Конференция', 'Conference'),
  t('Съезд', 'Congress'),
  t('Спектакль', 'Performance', 'Спектакли', 'Performances'),
  t('Фестиваль', 'Festival'),
  t('Церемония', 'Ceremony'),
  t('Чествование', 'Tribute'),
  t('Творческий вечер', 'Artist’s evening'),
  t('Выставка', 'Exhibition', 'Выставки', 'Exhibitions'),
  t('Показ', 'Screening', 'Показы', 'Screenings'),
  t('Презентация', 'Presentation', 'Презентации', 'Presentations'),
  t('Экскурсия', 'Guided tour'),
  t('Лекция', 'Lecture'),
  t('Детям', 'For children', 'Детям', 'For children'),
  t('Кинопоказ', 'Film screening'),
  t('Премия', 'Award ceremony'),
  t('Приём', 'Reception'),
];

const bi = (v: unknown): Category => {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return { ru: String(o.ru ?? '').trim(), en: String(o.en ?? '').trim() };
  }
  return { ru: typeof v === 'string' ? v.trim() : '', en: '' };
};

/** JSON из настройки → список тегов. `null` у raw (настройки нет) → запасной список. */
export function parseTags(raw: string | null | undefined): Tag[] {
  if (raw === null || raw === undefined) return DEFAULT_TAGS;
  if (!raw.trim()) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return DEFAULT_TAGS;
    return arr
      .map((x) => {
        const name = bi(x?.name);
        const filter = bi(x?.filter);
        return { name: { ru: name.ru, en: name.en || name.ru }, filter };
      })
      .filter((x) => x.name.ru);
  } catch {
    return DEFAULT_TAGS;
  }
}

/** Теги для форм админки (грузятся из настроек). */
export function useAdminTags(): Tag[] {
  const [tags, setTags] = useState<Tag[]>(DEFAULT_TAGS);
  useEffect(() => {
    adminApi
      .getSettings()
      .then((rows: { key: string; value_ru: string | null }[]) => {
        const row = rows.find((r) => r.key === TAGS_SETTING_KEY);
        setTags(parseTags(row ? row.value_ru ?? '' : null));
      })
      .catch(() => {});
  }, []);
  return tags;
}

/** Все теги события: основная категория + дополнительные. */
export function eventTagList(event: Event): BilingualString[] {
  return [event.tag, ...(event.tags ?? [])].filter((x) => x && (x.ru || x.en));
}

/** Подходит ли событие под тег фильтра. Сравнение без регистра и по вхождению:
 *  «Гала-концерт» попадает в «Концерт», «Кинопоказ» — в «Показ». */
export function eventMatchesTag(event: Event, tag: Tag): boolean {
  const keys = [tag.name.ru, tag.name.en].map((s) => s.toLowerCase()).filter(Boolean);
  return eventTagList(event).some((et) =>
    [et.ru, et.en].some((v) => {
      const s = (v || '').toLowerCase();
      return s && keys.some((k) => s.includes(k));
    })
  );
}
