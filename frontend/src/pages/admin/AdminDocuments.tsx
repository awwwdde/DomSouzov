import { useState } from 'react';
import AdminCrudPage from '../../components/admin/AdminCrudPage';
import { adminApi } from '../../api/client';

/* ============================================================ */
/* Нормативные документы: PDF и/или текст для чтения на сайте,   */
/* дата и версия редакции, журнал изменений (только для админки). */
/* ============================================================ */

const EMPTY = {
  id: 0,
  slug: '',
  doc_type_ru: '', doc_type_en: '',
  title_ru: '', title_en: '',
  description_ru: '', description_en: '',
  content_ru: '', content_en: '',
  file_url: '',
  doc_date: '',
  version: '',
  changelog: '',
  is_active: true,
  sort_order: 0,
};

type Doc = typeof EMPTY;
type LogEntry = { date: string; version: string; note: string };

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

/** «Лицензионное соглашение» → «licenzionnoe-soglashenie». */
function slugify(s: string): string {
  return s
    .toLowerCase()
    .split('')
    .map((c) => (c in TRANSLIT ? TRANSLIT[c] : c))
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** «ДД.ММ.ГГГГ» ↔ значение <input type="date">. */
const ruToIso = (s: string) => {
  const m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
const isoToRu = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
};
const todayRu = () => isoToRu(new Date().toISOString().slice(0, 10));

function parseLog(s: string): LogEntry[] {
  try {
    const a = JSON.parse(s || '[]');
    return Array.isArray(a)
      ? a.map((x) => ({ date: String(x?.date ?? ''), version: String(x?.version ?? ''), note: String(x?.note ?? '') }))
      : [];
  } catch {
    return [];
  }
}

export default function AdminDocuments() {
  return (
    <AdminCrudPage
      title="Документы"
      subtitle="НОРМАТИВНЫЕ ДОКУМЕНТЫ · PDF · ВЕРСИИ"
      columns={[
        { key: 'title_ru', label: 'Название' },
        { key: 'doc_type_ru', label: 'Вид' },
        { key: 'doc_date', label: 'Редакция', render: (r: Doc) => [r.doc_date, r.version && `v${r.version}`].filter(Boolean).join(' · ') || '—' },
        { key: 'file_url', label: 'Формат', render: (r: Doc) => [r.file_url && 'PDF', r.content_ru && 'HTML'].filter(Boolean).join(' + ') || '—' },
        { key: 'is_active', label: 'Активно', render: (r: Doc) => (r.is_active ? '✓' : '✗') },
      ]}
      searchKeys={['title_ru', 'title_en', 'doc_type_ru', 'description_ru', 'slug']}
      emptyText="Документов пока нет — нажмите «Добавить»"
      fetchFn={adminApi.getDocuments}
      deleteFn={adminApi.deleteDocument}
      renderForm={(item, onSave, onCancel) => <DocumentForm item={item} onSave={onSave} onCancel={onCancel} />}
    />
  );
}

function DocumentForm({ item, onSave, onCancel }: { item: unknown; onSave: () => void; onCancel: () => void }) {
  const [form, setForm] = useState<Doc>(() => {
    const base = { ...EMPTY, ...((item as Doc) || {}) };
    for (const k of Object.keys(EMPTY) as (keyof Doc)[]) {
      if (base[k] === null || base[k] === undefined) (base as Record<string, unknown>)[k] = EMPTY[k];
    }
    if (!base.id && !base.doc_date) base.doc_date = todayRu();
    return base;
  });
  // Для нового документа адрес идёт за названием, пока его не правили вручную.
  const [slugTouched, setSlugTouched] = useState(Boolean((item as Doc)?.id));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const log = parseLog(form.changelog);
  const setLog = (arr: LogEntry[]) => setForm((p) => ({ ...p, changelog: arr.length ? JSON.stringify(arr) : '' }));

  const set = (key: keyof Doc) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const uploadPdf = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      alert('Нужен файл PDF');
      return;
    }
    setUploading(true);
    try {
      const url = await adminApi.uploadFile(file);
      setForm((p) => ({ ...p, file_url: url }));
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        slug: slugify(form.slug) || slugify(form.title_ru),
        sort_order: Number(form.sort_order) || 0,
        file_url: form.file_url || null,
      };
      if (form.id) await adminApi.updateDocument(form.id, payload);
      else await adminApi.createDocument(payload);
      onSave();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(typeof detail === 'string' ? detail : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-5 [&_input]:min-h-11 [&_input]:rounded-xl [&_input]:border [&_input]:border-zinc-200 [&_input]:bg-white [&_input]:px-3 [&_input]:outline-none [&_input]:transition [&_input:focus]:border-accent [&_label]:text-[10px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-[0.14em] [&_label]:text-zinc-500 [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-zinc-200 [&_textarea]:bg-white [&_textarea]:p-3 [&_textarea]:outline-none [&_textarea:focus]:border-accent">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <label>Название (RU)</label>
          <input
            value={form.title_ru}
            onChange={(e) => {
              const v = e.target.value;
              setForm((p) => ({ ...p, title_ru: v, slug: slugTouched ? p.slug : slugify(v) }));
            }}
            required
          />
        </div>
        <div className="grid gap-2">
          <label>Title (EN)</label>
          <input value={form.title_en} onChange={set('title_en')} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="grid gap-2">
          <label>Адрес страницы</label>
          <input
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm((p) => ({ ...p, slug: e.target.value }));
            }}
            placeholder="licenzionnoe-soglashenie"
            required
          />
          <span className="text-[11px] normal-case tracking-normal text-muted">
            Сайт: /documents/{slugify(form.slug) || '…'}
          </span>
        </div>
        <div className="grid gap-2">
          <label>Вид документа (RU)</label>
          <input value={form.doc_type_ru} onChange={set('doc_type_ru')} placeholder="Соглашение, Порядок, Положение…" />
        </div>
        <div className="grid gap-2">
          <label>Document type (EN)</label>
          <input value={form.doc_type_en} onChange={set('doc_type_en')} placeholder="Agreement, Rules…" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <label>Что регулирует (RU, 1–2 предложения)</label>
          <textarea value={form.description_ru} onChange={set('description_ru')} rows={3} />
        </div>
        <div className="grid gap-2">
          <label>Description (EN)</label>
          <textarea value={form.description_en} onChange={set('description_en')} rows={3} />
        </div>
      </div>

      <div className="grid gap-2">
        <label>Файл PDF</label>
        <div className="flex flex-wrap items-center gap-3">
          {form.file_url ? (
            <a href={form.file_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-ink underline underline-offset-4">
              Открыть текущий PDF ↗
            </a>
          ) : (
            <span className="text-sm text-muted">PDF не загружен — на сайте будет только текстовая версия.</span>
          )}
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-white px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink normal-case">
            {uploading ? 'Загрузка…' : form.file_url ? 'Заменить PDF' : 'Загрузить PDF'}
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { uploadPdf(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {form.file_url ? (
            <button type="button" onClick={() => setForm((p) => ({ ...p, file_url: '' }))} className="text-[11px] font-semibold uppercase tracking-[0.1em] text-red-600">
              Убрать PDF
            </button>
          ) : null}
        </div>
        <span className="text-[11px] normal-case tracking-normal text-muted">
          Загружайте итоговый PDF с защитой от редактирования (настраивается при сохранении PDF в Word / Acrobat).
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <label>Текст для чтения на сайте (RU)</label>
          <textarea value={form.content_ru} onChange={set('content_ru')} rows={14} />
        </div>
        <div className="grid gap-2">
          <label>Text (EN)</label>
          <textarea value={form.content_en} onChange={set('content_en')} rows={14} />
        </div>
      </div>
      <span className="-mt-3 text-[11px] normal-case tracking-normal text-muted">
        Каждый пункт — с новой строки. Строка «Раздел 1. …» становится заголовком раздела и попадает в оглавление,
        строка с «— » в начале — пунктом списка. Если текст пуст, кнопка «Открыть» ведёт сразу на PDF.
      </span>

      <div className="grid gap-4 md:grid-cols-[220px_160px]">
        <div className="grid gap-2">
          <label>Дата публикации / обновления</label>
          <input type="date" value={ruToIso(form.doc_date)} onChange={(e) => setForm((p) => ({ ...p, doc_date: isoToRu(e.target.value) }))} />
        </div>
        <div className="grid gap-2">
          <label>Версия</label>
          <input value={form.version} onChange={set('version')} placeholder="1.0" />
        </div>
      </div>

      <div className="grid gap-2">
        <label>Журнал изменений (на сайте не показывается)</label>
        <div className="grid gap-2">
          {log.map((row, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-[150px_100px_1fr_auto]">
              <input value={row.date} placeholder="ДД.ММ.ГГГГ" onChange={(e) => setLog(log.map((r, j) => (j === i ? { ...r, date: e.target.value } : r)))} />
              <input value={row.version} placeholder="Версия" onChange={(e) => setLog(log.map((r, j) => (j === i ? { ...r, version: e.target.value } : r)))} />
              <input value={row.note} placeholder="Что изменилось" onChange={(e) => setLog(log.map((r, j) => (j === i ? { ...r, note: e.target.value } : r)))} />
              <button type="button" onClick={() => setLog(log.filter((_, j) => j !== i))} className="px-3 text-sm text-red-600" aria-label="Удалить запись">
                ×
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setLog([...log, { date: form.doc_date || todayRu(), version: form.version, note: '' }])}
          className="inline-flex min-h-10 w-fit items-center rounded-full border border-line bg-white px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink"
        >
          + Запись в журнал
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-6">
        <label className="inline-flex items-center gap-2 text-sm normal-case tracking-normal text-ink">
          <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))} />
          Активно (публикуется)
        </label>
        <div className="grid w-32 gap-2">
          <label>Порядок</label>
          <input type="number" value={form.sort_order} onChange={set('sort_order')} />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className="inline-flex min-h-10 items-center justify-center rounded-full border border-accent bg-accent px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-60"
          disabled={saving || uploading}
        >
          {saving ? 'Сохранение...' : 'СОХРАНИТЬ →'}
        </button>
        <button
          type="button"
          className="inline-flex min-h-10 items-center justify-center rounded-full border border-line bg-white px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em]"
          onClick={onCancel}
        >
          ОТМЕНА
        </button>
      </div>
    </form>
  );
}
