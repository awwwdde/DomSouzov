import { useSite } from '../context/SiteContext';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, X } from 'lucide-react';
import type { Event, Lang } from '../types';
import { useReducedMotionActive } from '../lib/motion';

/* ============================================================ */
/* Кнопка «Купить билет».                                        */
/*  • обычный режим — ссылка ticket_url в новой вкладке;          */
/*  • виджет Тикетленда (ticket_widget) — окно с iframe виджета   */
/*    прямо на сайте. Режимы взаимоисключающие (см. админку).     */
/* ============================================================ */

/** Есть ли у события способ купить билет. */
export function hasTicket(event: Event): boolean {
  if (!event.has_ticket) return false;
  return event.ticket_widget ? Boolean(event.ticket_widget_url) : Boolean(event.ticket_url);
}

export default function TicketButton({
  event,
  lang,
  className,
  children,
}: {
  event: Event;
  lang: Lang;
  className: string;
  children?: React.ReactNode;
}) {
  const { tx } = useSite();
  const [open, setOpen] = useState(false);
  if (!hasTicket(event)) return null;
  const label = children ?? tx('common_buy_ticket');

  if (!event.ticket_widget) {
    return (
      <a href={event.ticket_url!} target="_blank" rel="noopener noreferrer" className={className}>
        {label}
      </a>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <TicketWidgetModal
        open={open}
        onClose={() => setOpen(false)}
        url={event.ticket_widget_url!}
        title={event.title[lang] || event.title.ru}
        lang={lang}
      />
    </>
  );
}

function TicketWidgetModal({
  open,
  onClose,
  url,
  title,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  url: string;
  title: string;
  lang: Lang;
}) {
  const { tx } = useSite();
  const reduced = useReducedMotionActive();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/70 p-0 md:p-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={tx('common_ticket_modal')}
          data-lenis-prevent
        >
          <motion.div
            className="flex h-full w-full max-w-[1100px] flex-col bg-paper md:h-[86vh]"
            initial={reduced ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduced ? undefined : { y: 16, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                  {tx('common_ticket_modal')}
                </div>
                <div className="truncate font-heading text-lg font-bold uppercase tracking-[0.02em] text-ink">{title}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden items-center gap-1.5 border border-line px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink transition hover:border-ink sm:inline-flex"
                >
                  <ExternalLink size={13} />
                  {tx('common_ticket_newtab')}
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={lang === 'ru' ? 'Закрыть' : 'Close'}
                  className="inline-flex h-10 w-10 items-center justify-center border border-line text-ink transition hover:border-ink"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <iframe
              src={url}
              title={lang === 'ru' ? 'Виджет покупки билетов' : 'Ticket widget'}
              className="w-full flex-1 border-0 bg-white"
              allow="payment"
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
