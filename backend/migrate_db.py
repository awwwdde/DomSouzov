"""Лёгкие миграции: идемпотентно добавляют недостающие колонки.

Работает и на SQLite, и на PostgreSQL. `Base.metadata.create_all` создаёт
только отсутствующие ТАБЛИЦЫ, но не добавляет новые КОЛОНКИ в уже
существующие — поэтому при добавлении полей в модели нужно прогонять это.
"""
import json

from sqlalchemy import text

from database import engine, SessionLocal
from config import settings


def migrate_sqlite() -> None:
    is_sqlite = settings.DATABASE_URL.startswith("sqlite")
    bool_default = "BOOLEAN DEFAULT 0" if is_sqlite else "BOOLEAN DEFAULT FALSE"

    columns = [
        ("media_files", "original_name", "VARCHAR"),
        ("chunked_media_uploads", "original_name", "VARCHAR"),
        ("events", "has_ticket", bool_default),
        ("events", "ticket_url", "VARCHAR"),
        ("events", "is_pinned", bool_default),
        ("events", "pin_order", "INTEGER DEFAULT 0"),
        ("events", "age_rating", "VARCHAR"),
        ("events", "duration_minutes", "INTEGER"),
        ("events", "image_vertical", "VARCHAR"),
        ("events", "is_lead", bool_default),
        ("events", "dates", "TEXT"),
        ("events", "ticket_widget", bool_default),
        ("events", "ticket_widget_url", "VARCHAR"),
        ("events", "tags", "TEXT"),
        ("partners", "role_ru", "VARCHAR"),
        ("partners", "role_en", "VARCHAR"),
        ("news", "is_pinned", bool_default),
        ("news", "pin_order", "INTEGER DEFAULT 0"),
        ("news", "gallery", "TEXT"),
        ("gallery", "category_id", "INTEGER"),
        ("gallery", "is_video", bool_default),
        ("gallery", "video_url", "VARCHAR"),
        ("gallery_categories", "cover_video", "VARCHAR"),
        ("about_timeline_events", "tag_ru", "VARCHAR"),
        ("about_timeline_events", "tag_en", "VARCHAR"),
        ("admin_users", "is_super", bool_default),
        ("admin_users", "token_version", "INTEGER DEFAULT 0"),
        ("halls", "gallery", "TEXT"),
        ("halls", "scheme", "VARCHAR"),
        ("halls", "schemes", "TEXT"),
        ("halls", "equipment_blocks", "TEXT"),
        ("halls", "equipment_ru", "TEXT"),
        ("halls", "equipment_en", "TEXT"),
        ("halls", "rider_only", bool_default),
        ("organizer_requests", "attachment_url", "VARCHAR"),
        ("organizer_requests", "attachment_name", "VARCHAR"),
    ]

    for table, col, coltype in columns:
        if is_sqlite:
            # SQLite не поддерживает IF NOT EXISTS для ADD COLUMN — ловим ошибку.
            sql = f"ALTER TABLE {table} ADD COLUMN {col} {coltype}"
        else:
            sql = f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} {coltype}"
        try:
            with engine.begin() as conn:
                conn.execute(text(sql))
        except Exception:
            pass


# Теги мероприятий и новостей по умолчанию. Редактируются в админке
# («Настройки → Теги»), хранятся JSON-списком в site_settings.event_tags.
# `filter` — подпись кнопки в фильтре афиши; пусто → тег не в фильтре.
DEFAULT_TAGS = [
    ("Концерт", "Concert", "Концерты", "Concerts"),
    ("Гала-концерт", "Gala concert", "", ""),
    ("Бал", "Ball", "Балы", "Balls"),
    ("Форум", "Forum", "Форумы", "Forums"),
    ("Конференция", "Conference", "", ""),
    ("Съезд", "Congress", "", ""),
    ("Спектакль", "Performance", "Спектакли", "Performances"),
    ("Фестиваль", "Festival", "", ""),
    ("Церемония", "Ceremony", "", ""),
    ("Чествование", "Tribute", "", ""),
    ("Творческий вечер", "Artist’s evening", "", ""),
    ("Выставка", "Exhibition", "Выставки", "Exhibitions"),
    ("Показ", "Screening", "Показы", "Screenings"),
    ("Презентация", "Presentation", "Презентации", "Presentations"),
    ("Экскурсия", "Guided tour", "", ""),
    ("Лекция", "Lecture", "", ""),
    ("Детям", "For children", "Детям", "For children"),
    ("Кинопоказ", "Film screening", "", ""),
    ("Премия", "Award ceremony", "", ""),
    ("Приём", "Reception", "", ""),
]


def seed_default_documents() -> None:
    """Создаёт стартовые нормативные документы, если раздел ещё пуст."""
    from models import NormativeDocument
    from default_documents import DEFAULT_DOCUMENTS, FIRST_DATE

    db = SessionLocal()
    try:
        if db.query(NormativeDocument).first():
            return
        log = json.dumps([{"date": FIRST_DATE, "version": "1.0", "note": "Первая редакция"}], ensure_ascii=False)
        for d in DEFAULT_DOCUMENTS:
            db.add(NormativeDocument(**d, doc_date=FIRST_DATE, version="1.0", changelog=log, is_active=True))
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


def seed_default_tags() -> None:
    """Создаёт список тегов, если его ещё нет (существующий не трогаем —
    даже пустой: значит, админ сам всё удалил)."""
    from models import SiteSettings

    db = SessionLocal()
    try:
        if db.query(SiteSettings).filter_by(key="event_tags").first():
            return
        items = [
            {"name": {"ru": ru, "en": en}, "filter": {"ru": fru, "en": fen}}
            for ru, en, fru, fen in DEFAULT_TAGS
        ]
        raw = json.dumps(items, ensure_ascii=False)
        db.add(SiteSettings(key="event_tags", value_ru=raw, value_en=raw))
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()
