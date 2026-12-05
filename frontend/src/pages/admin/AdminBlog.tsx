import MediaLibraryButton from '../../components/admin/MediaLibraryButton';
import { useRef, useState } from 'react';
import AdminCrudPage from '../../components/admin/AdminCrudPage';
import ImageUpload from '../../components/admin/ImageUpload';
import RichTextArea from '../../components/admin/RichTextArea';
import { adminApi } from '../../api/client';
import { useAdminTags } from '../../lib/categories';
import { toEmbedUrl } from '../../lib/video';

const EMPTY = {
  id: 0,
  tag_ru: '', tag_en: '',
  title_ru: '', title_en: '',
  excerpt_ru: '', excerpt_en: '',
  content_ru: '', content_en: '',
  image: '',
  media: '',
  is_active: true,
  sort_order: 0,
  created_at: '',
};

type Media = { type: 'image' | 'video' | 'embed'; url: string };

function parseMedia(s: string): Media[] {
  try {
    const a = JSON.parse(s || '[]');
    if (!Array.isArray(a)) return [];
    return a
      .filter((x) => x && typeof x.url === 'string' && x.url)
      .map((x) => ({ type: x.type === 'video' || x.type === 'embed' ? x.type : 'image', url: x.url }));
  } catch {
    return [];
  }
}

/** Имя файла / адрес — подпись для плашки видео. */
function shortName(url: string): string {
  try {
    const u = new URL(url, window.location.origin);
    return u.origin === window.location.origin ? decodeURIComponent(u.pathname.split('/').pop() || 'видео') : u.hostname;
  } catch {
    return url;
  }
}

/** ISO-строка → значение для <input type="datetime-local"> (локальное время). */
function toLocalInput(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function postDate(row: typeof EMPTY): Date | null {
  if (!row.created_at) return null;
  const d = new Date(row.created_at);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function AdminBlog() {
  return (
    <AdminCrudPage
      title="Блог"
      subtitle="ЗАПИСИ · ФОТО · ВИДЕО"
      columns={[
        { key: 'title_ru', label: 'Заголовок (RU)' },
        { key: 'tag_ru', label: 'Тег' },
        {
          key: 'created_at',
          label: 'Дата',
          render: (r: typeof EMPTY) =>
            postDate(r)?.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' }) ?? '—',
        },
        {
          key: 'media',
          label: 'Медиа',
          render: (r: typeof EMPTY) => {
            const m = parseMedia(r.media);
            const photos = m.filter((x) => x.type === 'image').length;
            const videos = m.length - photos;
            return `${photos} фото · ${videos} видео`;
          },
        },
        { key: 'is_active', label: 'Активно', render: (r: typeof EMPTY) => (r.is_active ? '✓' : '✗') },
      ]}
      searchKeys={['title_ru', 'title_en', 'tag_ru', 'excerpt_ru']}
      getDate={postDate}
      defaultSort="date-desc"
      emptyText="Записей пока нет — нажмите «Добавить»"
      fetchFn={adminApi.getBlog}
      deleteFn={adminApi.deleteBlog}
      renderForm={(item, onSave, onCancel) => <BlogForm item={item} onSave={onSave} onCancel={onCancel} />}
    />
  );
}

function BlogForm({ item, onSave, onCancel }: { item: unknown; onSave: () => void; onCancel: () => void }) {
  const tags = useAdminTags().map((t) => t.name);
  const [form, setForm] = useState(() => {
    const base = { ...EMPTY, ...((item as typeof EMPTY) || {}) };
    for (const k of ['tag_ru', 'tag_en', 'excerpt_ru', 'excerpt_en', 'content_ru', 'content_en', 'image', 'media'] as const) {
      base[k] = base[k] || '';
    }
    return base;
  });
  const [publishAt, setPublishAt] = useState(toLocalInput((item as typeof EMPTY)?.created_at || ''));
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [videoLink, setVideoLink] = useState('');
  const dragIndexRef = useRef<number | null>(null);

  const media = parseMedia(form.media);
  const setMedia = (arr: Media[]) => setForm((p) => ({ ...p, media: arr.length ? JSON.stringify(arr) : '' }));

  const addFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setBusy(true);
    try {
      const uploaded: Media[] = [];
      for (const f of Array.from(files)) {
        const url = await adminApi.uploadFile(f);
        uploaded.push({ type: f.type.startsWith('video') ? 'video' : 'image', url });
      }
      setMedia([...media, ...uploaded]);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setBusy(false);
    }
  };

  const addVideoLink = () => {
    const url = videoLink.trim();
    if (!url) return;
    if (!toEmbedUrl(url)) {
      alert('Поддерживаются ссылки YouTube, Rutube и VK Видео. Видеофайл загрузите кнопкой «+ Фото / видео».');
      return;
    }
    setMedia([...media, { type: 'embed', url }]);
    setVideoLink('');
  };

  const moveMedia = (from: number, to: number) => {
    if (to < 0 || to >= media.length || from === to) return;
    const next = [...media];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    setMedia(next);
  };

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        tag_ru: form.tag_ru || null,
        tag_en: form.tag_en || null,
        created_at: publishAt ? new Date(publishAt).toISOString() : null,
      };
      if (form.id) await adminApi.updateBlog(form.id, payload);
      else await adminApi.createBlog(payload);
      onSave();
    } catch {
      alert('Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-5 [&_input]:min-h-11 [&_input]:rounded-xl [&_input]:border [&_input]:border-zinc-200 [&_input]:bg-white [&_input]:px-3 [&_input]:outline-none [&_input]:transition [&_input:focus]:border-accent [&_label]:text-[10px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-[0.14em] [&_label]:text-zinc-500 [&_select]:min-h-11 [&_select]:rounded-xl [&_select]:border [&_select]:border-line [&_select]:bg-white [&_select]:px-3 [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-zinc-200 [&_textarea]:bg-white [&_textarea]:p-3 [&_textarea]:outline-none [&_textarea:focus]:border-accent">
      <div className="grid max-w-sm gap-2">
        <label>Тег (необязательно)</label>
        <select
          value={form.tag_ru}
          onChange={(e) => {
            const ru = e.target.value;
            const en = tags.find((c) => c.ru === ru)?.en || ru;
            setForm((p) => ({ ...p, tag_ru: ru, tag_en: ru ? en : '' }));
          }}
        >
          <option value="">— без тега —</option>
          {form.tag_ru && !tags.some((c) => c.ru === form.tag_ru) ? (
            <option value={form.tag_ru}>{form.tag_ru} (старый тег)</option>
          ) : null}
          {tags.map((c) => (
            <option key={c.ru} value={c.ru}>{c.ru}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <label>Заголовок (RU)</label>
          <input value={form.title_ru} onChange={set('title_ru')} required />
        </div>
        <div className="grid gap-2">
          <label>Title (EN)</label>
          <input value={form.title_en} onChange={set('title_en')} required />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <label>Анонс (RU)</label>
          <textarea value={form.excerpt_ru} onChange={set('excerpt_ru')} rows={3} />
        </div>
        <div className="grid gap-2">
          <label>Excerpt (EN)</label>
          <textarea value={form.excerpt_en} onChange={set('excerpt_en')} rows={3} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <label>Текст записи (RU)</label>
          <RichTextArea value={form.content_ru} onChange={(v) => setForm((p) => ({ ...p, content_ru: v }))} rows={10} />
        </div>
        <div className="grid gap-2">
          <label>Post text (EN)</label>
          <RichTextArea value={form.content_en} onChange={(v) => setForm((p) => ({ ...p, content_en: v }))} rows={10} />
        </div>
      </div>
      <span className="-mt-3 text-[11px] normal-case tracking-normal text-muted">
        Абзацы разделяйте переносом строки. Кнопка «Фото в текст» вставляет изображение прямо в текст на месте курсора.
      </span>

      <ImageUpload
        label="Обложка карточки (если пусто — первое фото из медиа)"
        value={form.image}
        onChange={(url) => setForm((p) => ({ ...p, image: url }))}
      />

      <div className="grid gap-2">
        <label>Фото и видео записи</label>
        <span className="text-[11px] normal-case tracking-normal text-muted">
          Загружайте фото и видеофайлы (можно пачкой) или добавьте ссылку на видео YouTube / Rutube / VK.
          Перетащите карточку, чтобы изменить порядок.
        </span>
        <div className="flex flex-wrap gap-3">
          {media.map((m, i) => (
            <div
              key={`${m.url}-${i}`}
              draggable
              onDragStart={(e) => {
                dragIndexRef.current = i;
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndexRef.current !== null) moveMedia(dragIndexRef.current, i);
                dragIndexRef.current = null;
              }}
              className="group relative h-28 w-36 cursor-move select-none overflow-hidden rounded-lg border border-line bg-ink"
            >
              {m.type === 'image' ? (
                <img src={m.url} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-neutral-800 to-neutral-950 text-paper">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-lg">▶</span>
                  <span className="max-w-[120px] truncate px-2 text-[10px] text-white/70">{shortName(m.url)}</span>
                  <span className="absolute left-1 top-1 rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-paper">
                    {m.type === 'embed' ? 'ссылка' : 'видео'}
                  </span>
                </div>
              )}
              <span className="absolute bottom-1 left-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-paper">
                {i + 1}
              </span>
              <button
                type="button"
                onClick={() => setMedia(media.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-red-600/90 text-sm text-white opacity-0 transition group-hover:opacity-100"
                aria-label="Удалить"
              >
                ×
              </button>
            </div>
          ))}
          <MediaLibraryButton multiple disabled={busy} onSelect={(items) => setMedia([...media, ...items.map((item) => ({ type: item.type, url: item.url }))])} />
          <label className="flex h-28 w-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line bg-paper text-xs font-semibold text-ink transition hover:border-ink">
            {busy ? 'Загрузка…' : '+ Фото / видео'}
            <span className="text-[10px] font-normal text-muted">можно пачкой</span>
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div className="mt-1 flex max-w-2xl flex-wrap gap-2">
          <input
            className="min-w-0 flex-1"
            value={videoLink}
            onChange={(e) => setVideoLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addVideoLink();
              }
            }}
            placeholder="https://rutube.ru/video/… или https://youtu.be/…"
          />
          <button
            type="button"
            onClick={addVideoLink}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-white px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink"
          >
            + Ссылка на видео
          </button>
        </div>
      </div>

      <div className="grid max-w-xs gap-2">
        <label>Дата и время публикации</label>
        <input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
        <span className="text-[11px] normal-case tracking-normal text-muted">
          Если оставить пустым — текущие дата и время. Записи на сайте идут от новых к старым.
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-6">
        <label className="inline-flex items-center gap-2 text-sm normal-case tracking-normal text-ink">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
          />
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
          disabled={saving || busy}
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
