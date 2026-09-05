import { useSite } from '../context/SiteContext';

/* ============================================================ */
/* Соцсети сайта — один источник для шапки и подвала.            */
/*  Список берётся из админки (Настройки → Подвал → footer_socials), */
/*  иначе — из отдельных полей social_vk / social_max / social_dzen. */
/*  Показываем только заполненные ссылки — без «мёртвых» href.   */
/* ============================================================ */

export type SocialKind = 'vk' | 'telegram' | 'max' | 'youtube' | 'rutube' | 'ok' | 'dzen' | 'link';

export type Social = {
  label: string;
  href: string;
  /** Тип сети — определяет иконку. */
  kind: SocialKind;
};

type RawSocial = { label?: unknown; url?: unknown };

/** Определяем сеть по домену ссылки, а если не вышло — по подписи. */
export function socialKind(href: string, label = ''): SocialKind {
  const s = `${href} ${label}`.toLowerCase();
  if (/(^|[/.@])vk\.(com|ru)|vkontakte|вконтакте|\bvk\b/.test(s)) return 'vk';
  if (/t\.me|telegram|телеграм/.test(s)) return 'telegram';
  if (/max\.ru|\bmax\b|\bмакс\b/.test(s)) return 'max';
  if (/youtube\.com|youtu\.be|ютуб/.test(s)) return 'youtube';
  if (/rutube\.ru|рутуб/.test(s)) return 'rutube';
  if (/ok\.ru|odnoklassniki|одноклассники/.test(s)) return 'ok';
  if (/dzen\.ru|zen\.yandex|дзен/.test(s)) return 'dzen';
  return 'link';
}

/** Соцсети сайта в порядке, заданном в админке. */
export function useSocials(): Social[] {
  const { t, list, pickItem } = useSite();

  const custom = list<RawSocial>('footer_socials', [])
    .map((s) => ({ label: pickItem(s, 'label'), href: pickItem(s, 'url') }))
    .filter((s) => s.label && s.href);

  const legacy = [
    { label: 'ВКонтакте', href: t('social_vk') },
    { label: 'MAX', href: t('social_max') },
    { label: 'Дзен', href: t('social_dzen') },
  ].filter((s) => s.href && s.href.trim().length > 0);

  const source = custom.length > 0 ? custom : legacy;
  return source.map((s) => ({ ...s, kind: socialKind(s.href, s.label) }));
}
