import mimetypes
import os
import re
import sys
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, PlainTextResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

# Ensure imports always resolve to this local backend folder first.
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from sqlalchemy import text as _sql_text
from config import settings
from database import engine, Base, SessionLocal
from migrate_db import migrate_sqlite, seed_default_tags, seed_default_documents
from models import MediaFile, MediaVariant, ChunkedMediaUpload, ChunkedMediaPart
from routers import public, admin
import seo

Base.metadata.create_all(bind=engine)
migrate_sqlite()
seed_default_tags()
seed_default_documents()

# Прод определяем по не-SQLite БД (на проде — PostgreSQL). В проде прячем
# интерактивную схему API (/docs, /openapi.json) — меньше раскрываем поверхность.
_IS_PROD = not settings.DATABASE_URL.startswith("sqlite")
app = FastAPI(
    title="Дом Союзов CMS API",
    version="1.0.0",
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)

# CORS с credentials несовместим с origin "*" — и это опасно. Не допускаем.
_cors_origins = settings.cors_origins_list
if "*" in _cors_origins:
    raise RuntimeError(
        "CORS_ORIGINS не может содержать '*' при allow_credentials=True. "
        "Перечислите конкретные домены."
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Content-Security-Policy для HTML-документа SPA — основной барьер против XSS.
#
# Почему именно так:
#   • script-src   — свои бандлы + тег Яндекс.Метрики (mc.yandex.ru). 'unsafe-inline'
#                    НЕ нужен: счётчик подключается через createElement, а JSON-LD
#                    (<script type="application/ld+json">) браузером не исполняется
#                    и под script-src не подпадает;
#   • style-src    — 'unsafe-inline' обязателен: framer-motion анимирует элементы
#                    через атрибут style, без него анимации по всему сайту встанут;
#   • frame-src    — iframe карты на странице «Контакты» (yandex.ru/map-widget),
#                    виджет покупки билетов Тикетленда и видео в блоге
#                    (YouTube / Rutube / VK Видео);
#   • object-src   — 'none' и base-uri 'self' закрывают классические обходы CSP;
#   • frame-ancestors дублирует X-Frame-Options (его понимают современные браузеры).
_CSP = "; ".join([
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "img-src 'self' data: blob: https://mc.yandex.ru https://yandex.ru",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' https://mc.yandex.ru",
    "connect-src 'self' https://mc.yandex.ru",
    "frame-src https://yandex.ru https://mc.yandex.ru https://ticketland.ru https://*.ticketland.ru "
    "https://www.youtube.com https://www.youtube-nocookie.com https://rutube.ru https://vk.com https://vkvideo.ru",
    "upgrade-insecure-requests",
])


# Security-заголовки. В прод-сборке (один контейнер) FastAPI раздаёт SPA сам,
# nginx.conf не задействован — поэтому заголовки ставим здесь.
@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    # HSTS действует только поверх HTTPS; по HTTP браузер заголовок игнорирует,
    # поэтому слать его безопасно всегда.
    response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")

    # CSP вешаем только на HTML-документ. /uploads уже отдаёт собственный
    # `sandbox` (setdefault его не перезапишет), а /docs и /redoc в dev
    # рисуются инлайновыми скриптами Swagger — им строгая политика помешает.
    if response.headers.get("content-type", "").startswith("text/html") and not request.url.path.startswith(
        ("/docs", "/redoc")
    ):
        response.headers.setdefault("Content-Security-Policy", _CSP)
    return response

# Загрузки раздаём из БД (переживают редеплой), с фолбэком на диск (локалка).
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)


_RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")
# Размер отдаваемого куска: открытые/большие Range-запросы режем чанками, чтобы
# не вытаскивать из БД весь видеофайл и быстро стартовать воспроизведение.
_STREAM_CHUNK = 2 * 1024 * 1024  # 2 МБ
_UPLOAD_PART_BYTES = 8 * 1024 * 1024
_IS_SQLITE = settings.DATABASE_URL.startswith("sqlite")


def _read_blob_slice(db, media_id: int, start: int, length: int) -> bytes:
    """Читает из БД только нужный кусок файла, не загружая весь блоб в память."""
    if length <= 0:
        return b""
    # substr/substring — 1-индексные, поэтому start + 1.
    if _IS_SQLITE:
        sql = "SELECT substr(data, :s, :l) FROM media_files WHERE id = :id"
    else:
        sql = "SELECT substring(data FROM :s FOR :l) FROM media_files WHERE id = :id"
    row = db.execute(_sql_text(sql), {"s": start + 1, "l": length, "id": media_id}).first()
    if not row or row[0] is None:
        return b""
    return bytes(row[0])


def _read_chunked_slice(db, upload_id: str, start: int, length: int) -> bytes:
    """Собирает небольшой диапазон видео из затронутых частей БД."""
    if length <= 0:
        return b""
    first = start // _UPLOAD_PART_BYTES
    last = (start + length - 1) // _UPLOAD_PART_BYTES
    rows = (
        db.query(ChunkedMediaPart.part_index, ChunkedMediaPart.data)
        .filter(
            ChunkedMediaPart.upload_id == upload_id,
            ChunkedMediaPart.part_index >= first,
            ChunkedMediaPart.part_index <= last,
        )
        .order_by(ChunkedMediaPart.part_index)
        .all()
    )
    result = bytearray()
    end = start + length
    for part_index, data in rows:
        part_start = part_index * _UPLOAD_PART_BYTES
        left = max(start, part_start) - part_start
        right = min(end, part_start + len(data)) - part_start
        if right > left:
            result.extend(data[left:right])
    return bytes(result)


# ── Ресайз изображений «на лету» ─────────────────────────────────────────────
# Оригиналы (до 6000×4000) отдавались как есть — браузер тянул мегабайты и
# декодировал 24 Мпикс на каждой карточке, отсюда лаги при скролле. Здесь
# по ?w=<ширина> отдаём уменьшенную копию (только вниз, апскейла нет), при
# поддержке браузером — в WebP (Accept: image/webp). Визуально идентично.
#
# Кэш двухуровневый: lru_cache в памяти процесса (горячий путь) + таблица
# media_variants в БД (durable). Содержимое /uploads неизменяемо (хэш в имени),
# поэтому ключа (имя, ширина, формат) достаточно, и каждый размер считается один
# раз за всё время жизни — переживает редеплой. Плюс JPEG декодируем через
# draft() в пониженном разрешении: ресайз 24-Мпикс в разы дешевле, иначе
# открытие галереи с десятком фото клало CPU и картинки «висели».
import io as _io
from functools import lru_cache as _lru_cache

try:
    from PIL import Image as _PILImage, ImageOps as _PILImageOps
    _PIL_OK = True
except Exception:  # pragma: no cover
    _PIL_OK = False

# Дискретный набор ширин: снапим запрошенную ширину к ближайшей сверху, чтобы
# ограничить число вариантов в кэше и повысить попадания в кэш браузера/CDN.
_RESIZE_WIDTHS = (320, 480, 640, 768, 1024, 1280, 1600, 1920)


def _snap_width(w: int) -> int:
    for cand in _RESIZE_WIDTHS:
        if w <= cand:
            return cand
    return _RESIZE_WIDTHS[-1]


def _load_original(filename: str):
    """Байты оригинала из БД, иначе с диска (dev/legacy). None если нет."""
    db = SessionLocal()
    try:
        row = (
            db.query(MediaFile.data)
            .filter(MediaFile.filename == filename)
            .first()
        )
    finally:
        db.close()
    if row and row[0]:
        return bytes(row[0])
    safe_name = os.path.basename(filename)
    path = os.path.join(settings.UPLOAD_DIR, safe_name)
    if os.path.isfile(path):
        with open(path, "rb") as fh:
            return fh.read()
    return None


@_lru_cache(maxsize=512)
def _build_resized(filename: str, width: int, webp: bool, trim_alpha: bool = False):
    """Возвращает (bytes, content_type) уменьшенной копии или None при неудаче."""
    if not _PIL_OK:
        return None
    ext = os.path.splitext(filename)[1].lower()
    if webp:
        fmt, out_type = "webp", "image/webp"
    elif ext == ".png" or trim_alpha:
        fmt, out_type = "png", "image/png"
    else:
        fmt, out_type = "jpeg", "image/jpeg"

    variant_fmt = f"{fmt}-trim-alpha" if trim_alpha else fmt

    # 1) durable-кэш в БД
    db = SessionLocal()
    try:
        cached = (
            db.query(MediaVariant.data, MediaVariant.content_type)
            .filter(
                MediaVariant.filename == filename,
                MediaVariant.width == width,
                MediaVariant.fmt == variant_fmt,
            )
            .first()
        )
    finally:
        db.close()
    if cached and cached[0]:
        return bytes(cached[0]), cached[1]

    # 2) оригинал → ресайз
    data = _load_original(filename)
    if data is None:
        return None
    try:
        im = _PILImage.open(_io.BytesIO(data))
        # Быстрый декод JPEG в пониженном разрешении (в разы дешевле полного).
        try:
            im.draft(None, (width, width))
        except Exception:
            pass
        im = _PILImageOps.exif_transpose(im)  # учесть EXIF-ориентацию
        if trim_alpha and ("A" in im.getbands() or "transparency" in im.info):
            im = im.convert("RGBA")
            bounds = im.getchannel("A").getbbox()
            if bounds:
                im = im.crop(bounds)
        if im.width > width:
            new_h = max(1, round(im.height * width / im.width))
            im = im.resize((width, new_h), _PILImage.LANCZOS)
        out = _io.BytesIO()
        if fmt == "webp":
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
            im.save(out, format="WEBP", quality=82, method=4)
        elif fmt == "png":
            im.save(out, format="PNG", optimize=True)
        else:
            if im.mode != "RGB":
                im = im.convert("RGB")
            im.save(out, format="JPEG", quality=84, optimize=True, progressive=True)
        body = out.getvalue()
    except Exception:
        return None

    # 3) сохраняем в durable-кэш (best-effort; гонки/ошибки игнорируем)
    db = SessionLocal()
    try:
        db.add(
            MediaVariant(
                filename=filename,
                width=width,
                fmt=variant_fmt,
                content_type=out_type,
                data=body,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()
    return body, out_type


@app.get("/uploads/{filename}", include_in_schema=False)
def serve_upload(filename: str, request: Request):
    # Уменьшенная копия по ?w=<ширина> — работает и для БД, и для файлов на
    # диске. Отдаём целиком (варианты маленькие, Range не нужен). Формат — WebP,
    # если браузер прислал Accept: image/webp, иначе исходный jpeg/png.
    w_param = request.query_params.get("w")
    ext = os.path.splitext(filename)[1].lower()
    if w_param and ext in (".jpg", ".jpeg", ".png", ".webp"):
        try:
            req_w = int(w_param)
        except (TypeError, ValueError):
            req_w = 0
        if req_w > 0:
            want_webp = "image/webp" in request.headers.get("accept", "")
            trim_alpha = request.query_params.get("trim") == "alpha" and ext in (".png", ".webp")
            built = _build_resized(filename, _snap_width(req_w), want_webp, trim_alpha)
            if built is not None:
                body, out_type = built
                return Response(
                    content=body,
                    media_type=out_type,
                    headers={
                        "Cache-Control": "public, max-age=31536000, immutable",
                        "Content-Security-Policy": "sandbox",
                        "X-Content-Type-Options": "nosniff",
                        "Content-Length": str(len(body)),
                        "Vary": "Accept",
                    },
                )
            # при неудаче — обычная отдача оригинала ниже
    db = SessionLocal()
    try:
        chunked = (
            db.query(ChunkedMediaUpload)
            .filter(ChunkedMediaUpload.filename == filename)
            .first()
        )
        if chunked is not None:
            media_type = chunked.content_type or "application/octet-stream"
            size = chunked.size
            base_headers = {
                "Cache-Control": "public, max-age=31536000, immutable",
                "Accept-Ranges": "bytes",
                "Content-Security-Policy": "sandbox",
                "X-Content-Type-Options": "nosniff",
            }
            range_header = request.headers.get("range")
            if range_header:
                mr = _RANGE_RE.match(range_header.strip())
                if mr:
                    start_s, end_s = mr.group(1), mr.group(2)
                    if start_s == "" and end_s:
                        n = int(end_s)
                        start, end = max(0, size - n), size - 1
                    elif start_s:
                        start = int(start_s)
                        end = int(end_s) if end_s else size - 1
                    else:
                        start, end = 0, size - 1
                    if start >= size:
                        return Response(status_code=416, headers={**base_headers, "Content-Range": f"bytes */{size}"})
                    end = min(end, size - 1, start + _STREAM_CHUNK - 1)
                    body = _read_chunked_slice(db, chunked.upload_id, start, end - start + 1)
                    return Response(
                        content=body,
                        status_code=206,
                        media_type=media_type,
                        headers={
                            **base_headers,
                            "Content-Range": f"bytes {start}-{start + len(body) - 1}/{size}",
                            "Content-Length": str(len(body)),
                        },
                    )

            upload_id = chunked.upload_id
            def stream_parts():
                stream_db = SessionLocal()
                try:
                    stream_query = (
                        stream_db.query(ChunkedMediaPart.data)
                        .filter(ChunkedMediaPart.upload_id == upload_id)
                        .order_by(ChunkedMediaPart.part_index)
                        .yield_per(1)
                    )
                    for (data,) in stream_query:
                        yield bytes(data)
                finally:
                    stream_db.close()

            return StreamingResponse(
                stream_parts(),
                media_type=media_type,
                headers={**base_headers, "Content-Length": str(size)},
            )

        # Тянем только метаданные (id/тип/размер) — без самого блоба.
        meta = (
            db.query(MediaFile.id, MediaFile.content_type, MediaFile.size)
            .filter(MediaFile.filename == filename)
            .first()
        )
        if meta is not None:
            media_id, content_type, size = meta
            media_type = content_type or "application/octet-stream"
            if not size or size <= 0:
                # Легаси-строки без size — разово берём длину блоба.
                blob = db.query(MediaFile.data).filter(MediaFile.id == media_id).scalar() or b""
                size = len(blob)
            base_headers = {
                "Cache-Control": "public, max-age=31536000, immutable",
                "Accept-Ranges": "bytes",
                # Загруженный файл (напр. вредоносный SVG) при прямом открытии
                # не должен исполнять скрипты в origin сайта. `sandbox` блокирует
                # JS в документе, но не мешает встраиванию через <img>.
                "Content-Security-Policy": "sandbox",
                "X-Content-Type-Options": "nosniff",
            }
            range_header = request.headers.get("range")
            if range_header:
                mr = _RANGE_RE.match(range_header.strip())
                if mr:
                    start_s, end_s = mr.group(1), mr.group(2)
                    if start_s == "" and end_s == "":
                        start, end = 0, size - 1
                    elif start_s == "":  # суффиксный запрос: последние N байт
                        n = int(end_s)
                        start, end = max(0, size - n), size - 1
                    else:
                        start = int(start_s)
                        end = int(end_s) if end_s else size - 1
                    if start >= size:
                        return Response(
                            status_code=416,
                            headers={**base_headers, "Content-Range": f"bytes */{size}"},
                        )
                    end = min(end, size - 1)
                    # Чанк: не отдаём больше _STREAM_CHUNK за раз (быстрый старт + лёгкая БД).
                    end = min(end, start + _STREAM_CHUNK - 1)
                    chunk = _read_blob_slice(db, media_id, start, end - start + 1)
                    return Response(
                        content=chunk,
                        status_code=206,
                        media_type=media_type,
                        headers={
                            **base_headers,
                            "Content-Range": f"bytes {start}-{end}/{size}",
                            "Content-Length": str(len(chunk)),
                        },
                    )
            # Без Range (картинки, документы) — отдаём целиком.
            blob = db.query(MediaFile.data).filter(MediaFile.id == media_id).scalar() or b""
            return Response(
                content=blob,
                media_type=media_type,
                headers={**base_headers, "Content-Length": str(len(blob))},
            )
    finally:
        db.close()
    # Фолбэк: файл на диске (локальная разработка или legacy). FileResponse
    # сам поддерживает Range/Accept-Ranges.
    # Защита от traversal: имя файла не должно содержать путей.
    safe_name = os.path.basename(filename)
    path = os.path.join(settings.UPLOAD_DIR, safe_name)
    if os.path.isfile(path):
        return FileResponse(
            path,
            headers={"Content-Security-Policy": "sandbox", "X-Content-Type-Options": "nosniff"},
        )
    raise HTTPException(404, "File not found")

app.include_router(public.router)
app.include_router(admin.router)


# Healthcheck для awwwdde-panel: контейнер считается готовым, как только
# отсюда прилетает 200 (см. back/engine.py:wait_healthy в panel-репо).
@app.get("/healthz")
def healthz():
    return {"status": "ok", "service": "dom-soyuzov-cms"}


# Бэкомпат для старого пути.
@app.get("/api/health")
def health():
    return {"status": "ok", "service": "dom-soyuzov-cms"}


# ── SEO: robots.txt и sitemap.xml (динамически из БД) ────────────────────────
@app.get("/robots.txt", include_in_schema=False)
def robots_txt():
    return PlainTextResponse(seo.build_robots())


@app.get("/sitemap.xml", include_in_schema=False)
def sitemap_xml():
    db = SessionLocal()
    try:
        xml = seo.build_sitemap(db)
    finally:
        db.close()
    return Response(content=xml, media_type="application/xml")


# llms.txt — машиночитаемая выжимка сайта для LLM/AI-ассистентов (llmstxt.org).
@app.get("/llms.txt", include_in_schema=False)
def llms_txt():
    db = SessionLocal()
    try:
        txt = seo.build_llms_txt(db)
    finally:
        db.close()
    return PlainTextResponse(
        txt, headers={"Cache-Control": "public, max-age=3600"}
    )


# RSS-лента новостей — для агрегаторов и AI-краулеров.
@app.get("/rss.xml", include_in_schema=False)
def rss_xml():
    db = SessionLocal()
    try:
        xml = seo.build_rss(db)
    finally:
        db.close()
    return Response(
        content=xml,
        media_type="application/rss+xml",
        headers={"Cache-Control": "public, max-age=1800"},
    )


# ── Статика с долгим кэшем ───────────────────────────────────────────────────
# Python-таблица mimetypes не знает woff2 и отдавала шрифты как text/plain.
# Из-за этого браузер игнорировал <link rel="preload" type="font/woff2">
# и грузил такие шрифты повторно.
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("font/woff", ".woff")


class ImmutableStaticFiles(StaticFiles):
    """
    StaticFiles + явный Cache-Control на год.

    Без заголовка браузер применяет эвристику: считает файл свежим лишь ~10%
    от его возраста. Сразу после деплоя это почти ноль, поэтому бандлы и шрифты
    перезапрашивались на каждой загрузке.

    Годится только для файлов с неизменяемым содержимым: у бандлов Vite хэш в
    имени, у шрифтов имя кодирует семейство/начертание/подмножество. При замене
    самого файла шрифта его нужно переименовать, иначе у клиентов останется
    старая версия из кэша.
    """

    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


# ── SPA: раздаём собранный фронт тем же процессом ────────────────────────────
# Каталог задаётся переменной STATIC_DIR (см. Dockerfile в корне репо).
# Если статика не подмонтирована — гасим SPA-раздачу: удобно для dev-режима,
# где фронт крутится отдельно на Vite (порт 5173).
STATIC_DIR = os.environ.get("STATIC_DIR", "")
if STATIC_DIR and os.path.isdir(STATIC_DIR):
    _ASSETS = os.path.join(STATIC_DIR, "assets")
    if os.path.isdir(_ASSETS):
        app.mount("/assets", ImmutableStaticFiles(directory=_ASSETS), name="assets")

    # Шрифты раздаём отдельным монтированием, а не catch-all'ом: иначе каждый
    # .woff2 уходил с Content-Type text/plain и без Cache-Control.
    _FONTS = os.path.join(STATIC_DIR, "fonts")
    if os.path.isdir(_FONTS):
        app.mount("/fonts", ImmutableStaticFiles(directory=_FONTS), name="fonts")

    _INDEX = os.path.join(STATIC_DIR, "index.html")

    # index.html НЕ кэшируем: иначе браузер (особенно Safari на iOS) держит
    # старую оболочку и тянет старый хэшированный бандл после деплоя. Сами
    # ассеты в /assets кэшируются надолго — у них хэш в имени.
    _INDEX_HEADERS = {"Cache-Control": "no-cache, must-revalidate"}

    def _index_with_seo(full_path: str) -> HTMLResponse:
        """Отдаёт index.html с серверно внедрёнными мета-тегами по маршруту."""
        try:
            with open(_INDEX, "r", encoding="utf-8") as f:
                html_doc = f.read()
            db = SessionLocal()
            try:
                head = seo.build_head(full_path, db)
            finally:
                db.close()
            html_doc = seo.inject_head(html_doc, head)
            return HTMLResponse(content=html_doc, headers=_INDEX_HEADERS)
        except Exception:
            # При любой ошибке — отдаём обычный index.html, чтобы не уронить SPA.
            return FileResponse(_INDEX, headers=_INDEX_HEADERS)

    # Catch-all регистрируем ПОСЛЕДНИМ, чтобы /api/*, /uploads/*, /healthz
    # успели сматчиться выше. Файлы из корня сборки (favicon, manifest) —
    # отдаём как есть, всё остальное — index.html (с SEO) для React Router.
    _STATIC_ROOT = os.path.realpath(STATIC_DIR)

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        candidate = os.path.realpath(os.path.join(STATIC_DIR, full_path))
        # Защита от path traversal: файл отдаём, только если он реально лежит
        # внутри STATIC_DIR (иначе «../../etc/passwd» и т.п. читались бы с диска).
        within_static = candidate == _STATIC_ROOT or candidate.startswith(_STATIC_ROOT + os.sep)
        if full_path and within_static and os.path.isfile(candidate):
            return FileResponse(candidate)
        return _index_with_seo(full_path)
