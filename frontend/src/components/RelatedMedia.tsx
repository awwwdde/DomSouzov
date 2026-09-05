import { imgAttrs } from '../lib/img';

/* ============================================================ */
/* RELATED MEDIA — превью карточки «Похожие события / новости».  */
/*  Картинка своих пропорций во всю ширину колонки: без обрезки, */
/*  без рамок, полей и зума. Подсветка при наведении — только на  */
/*  заголовке карточки.                                          */
/* ============================================================ */

export default function RelatedMedia({
  src,
  alt,
  sizes = '(min-width:768px) 33vw, 100vw',
}: {
  src?: string | null;
  alt: string;
  sizes?: string;
}) {
  if (!src) return null;

  return (
    <img
      {...imgAttrs(src, sizes, 640)}
      alt={alt}
      loading="lazy"
      decoding="async"
      className="h-auto w-full"
    />
  );
}
