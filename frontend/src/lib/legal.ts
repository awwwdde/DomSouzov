import { useEffect, useState } from 'react';
import { getLegal } from '../api/client';

type LegalText = { ru: string; en: string };

/** Текст юр. документа (политика, согласие) — грузится отдельно, в общий
 *  /api/content не входит. null — ещё загружается (не мигаем заглушкой). */
export function useLegalText(key: 'privacy_body' | 'consent_body'): LegalText | null {
  const [text, setText] = useState<LegalText | null>(null);
  useEffect(() => {
    let alive = true;
    getLegal(key)
      .then((t) => alive && setText(t))
      .catch(() => alive && setText({ ru: '', en: '' }));
    return () => {
      alive = false;
    };
  }, [key]);
  return text;
}
