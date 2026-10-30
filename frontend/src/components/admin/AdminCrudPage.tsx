import { useState, useEffect, useMemo, ReactNode } from 'react';
import { ArrowLeft, Check, Plus, Search, X } from 'lucide-react';
import { btnGhost, btnPrimary, btnSm, btnSmDanger, card, input as inputCls } from './ui';

interface Column<T> {
  key: keyof T | string;
  label: string;
  render?: (row: T) => ReactNode;
}

type SortKey = 'default' | 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc';

interface AdminCrudPageProps<T extends { id: number }> {
  title: string;
  subtitle: string;
  columns: Column<T>[];
  fetchFn: () => Promise<T[]>;
  deleteFn: (id: number) => Promise<unknown>;
  renderForm: (item: T | null, onSave: () => void, onCancel: () => void) => ReactNode;
  emptyText?: string;
  /** Поля для текстового поиска (первое также используется для сортировки по названию). */
  searchKeys?: string[];
  /** Дата записи — для фильтра по периоду, сортировки и деления на прошедшие/будущие. */
  getDate?: (row: T) => Date | null;
  /** Дата для сортировки, если отличается от getDate (у мультидатных событий
   *  сортируем по первому сеансу, а «прошедшим» считаем по последнему). */
  getSortDate?: (row: T) => Date | null;
  /** Делить список на «Предстоящие» и «Прошедшие». */
  splitPast?: boolean;
  /** Сортировка по умолчанию. */
  defaultSort?: SortKey;
}

/** Начало суток — чтобы сравнение дат не зависело от времени. */
function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "YYYY-MM-DD" из <input type="date"> → локальная дата (без сдвига часового пояса). */
function fromISOInput(s: string): number | null {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

export default function AdminCrudPage<T extends { id: number }>({
  title,
  subtitle,
  columns,
  fetchFn,
  deleteFn,
  renderForm,
  emptyText = 'Нет записей',
  searchKeys,
  getDate,
  getSortDate,
  splitPast = false,
  defaultSort = 'default',
}: AdminCrudPageProps<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [editing, setEditing] = useState<T | null | 'new'>('none' as unknown as null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<number | null>(null);

  // ── Панель поиска и фильтров ────────────────────────────────────
  const [query, setQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<SortKey>(defaultSort);

  const load = () => {
    setLoading(true);
    fetchFn()
      .then(setItems)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleDelete = async (id: number) => {
    if (!confirm('Удалить запись?')) return;
    setDeleting(id);
    try {
      await deleteFn(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      alert('Ошибка при удалении');
    } finally {
      setDeleting(null);
    }
  };

  const getVal = (row: T, key: string): ReactNode => {
    const val = (row as Record<string, unknown>)[key];
    if (val === null || val === undefined) return <span className="text-zinc-300">—</span>;
    if (typeof val === 'boolean')
      return val ? <Check size={15} className="text-accent" /> : <X size={15} className="text-zinc-300" />;
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      if ('ru' in obj) return String(obj.ru);
    }
    return String(val);
  };

  /** Значение поля как строка — для поиска и сортировки по названию. */
  const textOf = (row: T, key: string): string => {
    const val = (row as Record<string, unknown>)[key];
    if (val === null || val === undefined) return '';
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      return String(obj.ru ?? obj.en ?? '');
    }
    return String(val);
  };

  const hasToolbar = Boolean(searchKeys?.length || getDate);

  // Фильтрация + сортировка.
  const visible = useMemo(() => {
    let list = [...items];

    const q = query.trim().toLowerCase();
    if (q && searchKeys?.length) {
      list = list.filter((row) => searchKeys.some((k) => textOf(row, k).toLowerCase().includes(q)));
    }

    if (getDate) {
      const from = fromISOInput(dateFrom);
      const to = fromISOInput(dateTo);
      if (from !== null || to !== null) {
        list = list.filter((row) => {
          const d = getDate(row);
          if (!d) return false;
          const t = startOfDay(d);
          if (from !== null && t < from) return false;
          if (to !== null && t > to) return false;
          return true;
        });
      }
    }

    const titleKey = searchKeys?.[0];
    const cmpTitle = (a: T, b: T) =>
      titleKey ? textOf(a, titleKey).localeCompare(textOf(b, titleKey), 'ru') : 0;
    const sortDate = getSortDate ?? getDate;
    const cmpDate = (a: T, b: T) => {
      if (!sortDate) return 0;
      const da = sortDate(a);
      const db = sortDate(b);
      // Записи без даты — всегда в конце.
      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;
      return da.getTime() - db.getTime();
    };

    if (sort === 'title-asc') list.sort(cmpTitle);
    else if (sort === 'title-desc') list.sort((a, b) => cmpTitle(b, a));
    else if (sort === 'date-asc') list.sort(cmpDate);
    else if (sort === 'date-desc') list.sort((a, b) => cmpDate(b, a));

    return list;
  }, [items, query, dateFrom, dateTo, sort, searchKeys, getDate, getSortDate]);

  // Деление на предстоящие / прошедшие.
  const groups = useMemo(() => {
    if (!splitPast || !getDate) return null;
    const today = startOfDay(new Date());
    const upcoming: T[] = [];
    const past: T[] = [];
    for (const row of visible) {
      const d = getDate(row);
      // Без даты — считаем предстоящими, чтобы запись не потерялась.
      if (!d || startOfDay(d) >= today) upcoming.push(row);
      else past.push(row);
    }
    return { upcoming, past };
  }, [visible, splitPast, getDate]);

  const filtersActive = Boolean(query || dateFrom || dateTo || sort !== defaultSort);
  const resetFilters = () => {
    setQuery('');
    setDateFrom('');
    setDateTo('');
    setSort(defaultSort);
  };

  const Header = ({ heading, right }: { heading: string; right: ReactNode }) => (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{subtitle}</div>
        <h1 className="mt-1.5 font-heading text-[clamp(30px,4vw,44px)] font-semibold uppercase leading-[0.95] tracking-[-0.02em] text-zinc-900">
          {heading}
        </h1>
      </div>
      {right}
    </div>
  );

  if (editing !== ('none' as unknown)) {
    return (
      <div className="grid gap-7">
        <Header
          heading={editing === null ? 'Новая запись' : 'Редактировать'}
          right={
            <button className={btnGhost} onClick={() => setEditing('none' as unknown as null)}>
              <ArrowLeft size={15} />
              Назад
            </button>
          }
        />
        <div className={`${card} p-5 md:p-6`}>
          {renderForm(
            editing === null ? null : (editing as T),
            () => {
              load();
              setEditing('none' as unknown as null);
            },
            () => setEditing('none' as unknown as null)
          )}
        </div>
      </div>
    );
  }

  /** Таблица записей — обычная функция, а не компонент: иначе React размонтирует её при вводе. */
  const renderTable = (rows: T[]) => (
    <div className={`overflow-hidden ${card}`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-500">
              {columns.map((col) => (
                <th className="px-5 py-3.5" key={String(col.key)}>
                  {col.label}
                </th>
              ))}
              <th className="px-5 py-3.5 text-right">Действия</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-b border-zinc-100 transition last:border-b-0 hover:bg-zinc-50/60" key={row.id}>
                {columns.map((col) => (
                  <td className="px-5 py-3.5 align-middle text-zinc-700" key={String(col.key)}>
                    {col.render ? col.render(row) : getVal(row, String(col.key))}
                  </td>
                ))}
                <td className="px-5 py-3.5 align-middle">
                  <div className="flex flex-wrap justify-end gap-2">
                    <button className={btnSm} onClick={() => setEditing(row)}>
                      Изменить
                    </button>
                    <button className={btnSmDanger} onClick={() => handleDelete(row.id)} disabled={deleting === row.id}>
                      {deleting === row.id ? '…' : 'Удалить'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  /** Заголовок секции («Предстоящие» / «Прошедшие») со счётчиком. */
  const sectionHead = (heading: string, count: number, tone: 'accent' | 'muted') => (
    <div className="flex items-center gap-3">
      <span className={`h-2 w-2 rounded-full ${tone === 'accent' ? 'bg-accent' : 'bg-zinc-300'}`} />
      <h2 className="text-[12px] font-bold uppercase tracking-[0.14em] text-zinc-700">{heading}</h2>
      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-500">
        {count}
      </span>
    </div>
  );

  return (
    <div className="grid gap-7">
      <Header
        heading={title}
        right={
          <button className={btnPrimary} onClick={() => setEditing(null)}>
            <Plus size={16} />
            Добавить
          </button>
        }
      />

      {hasToolbar && !loading && items.length > 0 ? (
        <div className={`${card} p-4`}>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            {searchKeys?.length ? (
              <div className="relative min-w-0 flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  className={`${inputCls} pl-9`}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={getDate ? 'Поиск по названию или дате…' : 'Поиск по названию…'}
                  aria-label="Поиск по названию"
                />
              </div>
            ) : null}

            {getDate ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="grid gap-1.5">
                  <label
                    className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500"
                    htmlFor="crud-date-from"
                  >
                    Дата с
                  </label>
                  <input
                    id="crud-date-from"
                    className={`${inputCls} w-[168px]`}
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <label
                    className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500"
                    htmlFor="crud-date-to"
                  >
                    Дата по
                  </label>
                  <input
                    id="crud-date-to"
                    className={`${inputCls} w-[168px]`}
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            <div className="grid gap-1.5">
              <label
                className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500"
                htmlFor="crud-sort"
              >
                Сортировка
              </label>
              <select
                id="crud-sort"
                className={`${inputCls} w-[210px]`}
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
              >
                <option value="default">По умолчанию</option>
                {getDate ? <option value="date-desc">Дата: новые сначала</option> : null}
                {getDate ? <option value="date-asc">Дата: старые сначала</option> : null}
                <option value="title-asc">Название: А → Я</option>
                <option value="title-desc">Название: Я → А</option>
              </select>
            </div>

            {filtersActive ? (
              <button className={btnGhost} onClick={resetFilters} type="button">
                <X size={15} />
                Сбросить
              </button>
            ) : null}
          </div>

          {filtersActive ? (
            <div className="mt-3 text-[12px] text-zinc-500">
              Показано <span className="font-semibold tabular-nums text-zinc-700">{visible.length}</span> из{' '}
              <span className="tabular-nums">{items.length}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <div className={`${card} p-10 text-center text-sm text-zinc-400`}>Загрузка…</div>
      ) : items.length === 0 ? (
        <div className={`${card} border-dashed p-12 text-center text-sm text-zinc-400`}>{emptyText}</div>
      ) : visible.length === 0 ? (
        <div className={`${card} border-dashed p-10 text-center text-sm text-zinc-400`}>
          Ничего не найдено по заданным условиям
        </div>
      ) : groups ? (
        <div className="grid gap-8">
          <section className="grid gap-3">
            {sectionHead('Предстоящие', groups.upcoming.length, 'accent')}
            {groups.upcoming.length ? (
              renderTable(groups.upcoming)
            ) : (
              <div className={`${card} border-dashed p-8 text-center text-sm text-zinc-400`}>
                Предстоящих мероприятий нет
              </div>
            )}
          </section>

          <section className="grid gap-3">
            {sectionHead('Прошедшие', groups.past.length, 'muted')}
            {groups.past.length ? (
              <div className="opacity-75 transition hover:opacity-100">{renderTable(groups.past)}</div>
            ) : (
              <div className={`${card} border-dashed p-8 text-center text-sm text-zinc-400`}>
                Прошедших мероприятий нет
              </div>
            )}
          </section>
        </div>
      ) : (
        renderTable(visible)
      )}
    </div>
  );
}
