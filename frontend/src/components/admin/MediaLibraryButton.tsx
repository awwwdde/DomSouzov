import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Film, Image as ImageIcon, Library, Loader2, Search, X } from 'lucide-react';
import { adminApi, type MediaLibraryItem } from '../../api/client';

type Kind = 'all' | 'image' | 'video';
interface Props {
  kind?: Kind;
  multiple?: boolean;
  disabled?: boolean;
  onSelect: (items: MediaLibraryItem[]) => void | Promise<void>;
}

/** Reuses stored URLs; selecting a file never copies or reuploads it. */
export default function MediaLibraryButton({ kind = 'all', multiple = false, disabled, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink disabled:opacity-50">
      <Library size={15} /> Из медиатеки
    </button>
    {open && createPortal(<MediaLibrary kind={kind} multiple={multiple} onClose={() => setOpen(false)} onSelect={onSelect} />, document.body)}
  </>;
}

function MediaLibrary({ kind, multiple, onClose, onSelect }: Required<Pick<Props, 'kind' | 'multiple' | 'onSelect'>> & { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Kind>(kind);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<MediaLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      adminApi.getMedia({ q: query, kind: filter, page }).then((data) => {
        if (active) { setItems(data.items); setTotal(data.total); }
      }).catch(() => { if (active) setError('Не удалось загрузить медиатеку. Повторите попытку.'); })
        .finally(() => { if (active) setLoading(false); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, filter, page, retry]);

  const apply = async () => {
    setSaving(true); setError('');
    try { await onSelect(selected); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось добавить файлы'); }
    finally { setSaving(false); }
  };

  return <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-3 sm:p-6" onClick={() => { if (!saving) onClose(); }}>
    <div ref={panel} role="dialog" aria-modal="true" aria-label="Медиатека сайта" className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white text-ink shadow-xl" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); if (!saving) onClose(); }
      if (e.key === 'Tab') {
        const controls = panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, [tabindex="0"]');
        const first = controls?.[0]; const last = controls?.[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    }}>
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-lg font-semibold">Медиатека сайта</h2>
        <button type="button" aria-label="Закрыть медиатеку" disabled={saving} onClick={onClose} className="p-2"><X size={20} /></button>
      </div>
      <div className="flex flex-wrap gap-3 p-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line px-3"><Search size={16} /><input aria-label="Поиск по названию файла" placeholder="Поиск по названию файла" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} className="min-h-11 w-full min-w-0 bg-transparent outline-none" /></div>
        {kind === 'all' && <select aria-label="Тип файлов" value={filter} onChange={(e) => { setFilter(e.target.value as Kind); setPage(1); }} className="rounded-xl border border-line px-3"><option value="all">Фото и видео</option><option value="image">Только фото</option><option value="video">Только видео</option></select>}
      </div>
      <div className="min-h-32 overflow-y-auto border-y border-line" aria-busy={loading}>
        {error && <div role="alert" className="p-4 text-red-700">{error} <button type="button" className="underline" onClick={() => setRetry((v) => v + 1)}>Повторить</button></div>}
        {loading ? <div className="flex items-center gap-2 p-6"><Loader2 className="animate-spin" size={18} /> Загрузка…</div> : !error && !items.length ? <p className="p-6 text-muted">{query ? 'Файлы не найдены.' : 'В медиатеке пока нет файлов. Загрузите фото или видео с устройства.'}</p> : !error && items.map((item) => {
          const checked = selected.some((s) => s.url === item.url);
          const Icon = item.type === 'video' ? Film : ImageIcon;
          return <button type="button" key={item.url} disabled={saving} aria-pressed={checked} onClick={() => setSelected((prev) => multiple ? checked ? prev.filter((s) => s.url !== item.url) : [...prev, item] : [item])} className={`flex w-full items-center gap-3 border-b border-line px-5 py-3 text-left hover:bg-paper ${checked ? 'bg-paper' : ''}`}>
            <Icon size={24} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1"><span className="block break-all text-sm">{item.name}</span><span className="text-xs text-muted">{item.type === 'video' ? 'Видео' : 'Фото'} · {(item.size / 1024 / 1024).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ</span></span>
            {checked && <Check size={20} className="shrink-0 text-accent" />}
          </button>;
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3 text-sm"><button type="button" disabled={page === 1 || loading || saving} onClick={() => setPage((v) => v - 1)}>← Назад</button><span>{page} / {Math.max(1, Math.ceil(total / 50))}</span><button type="button" disabled={page * 50 >= total || loading || saving} onClick={() => setPage((v) => v + 1)}>Далее →</button></div>
        <button type="button" disabled={!selected.length || saving || loading} onClick={() => void apply()} className="rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Добавление…' : `Добавить${multiple ? ` (${selected.length})` : ''}`}</button>
      </div>
    </div>
  </div>;
}
