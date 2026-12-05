import axios from 'axios';
import { SiteContent, Event, NewsArticle, BlogPost, NormativeDoc, Hall, GalleryImage, ReviewsResponse } from '../types';

const api = axios.create({ baseURL: '/api' });

const extractApiErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: string } | undefined)?.detail;
    return detail || error.message || 'Ошибка запроса';
  }
  return error instanceof Error ? error.message : 'Неизвестная ошибка';
};

// Auth token injection
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Public
/** fetch, а не axios: запрос должен совпасть с <link rel="preload" href="/api/content">
 *  в index.html (без лишних заголовков), тогда браузер отдаёт уже скачанный ответ,
 *  который начал грузиться параллельно с JS-бандлом. */
export const getContent = async (): Promise<SiteContent> => {
  const r = await fetch('/api/content', { credentials: 'same-origin' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

/** Юридический текст (политика, согласие) — не входит в /api/content. */
export const getLegal = (key: 'privacy_body' | 'consent_body'): Promise<{ ru: string; en: string }> =>
  api.get(`/legal/${key}`).then((r) => r.data);

export const getEvents = (): Promise<Event[]> =>
  api.get('/events').then((r) => r.data);

export const getEvent = (id: number): Promise<Event> =>
  api.get(`/events/${id}`).then((r) => r.data);

export const getNews = (): Promise<NewsArticle[]> =>
  api.get('/news').then((r) => r.data);

export const getNewsItem = (id: number): Promise<NewsArticle> =>
  api.get(`/news/${id}`).then((r) => r.data);

export const getBlogPost = (id: number): Promise<BlogPost> =>
  api.get(`/blog/${id}`).then((r) => r.data);

export const getDocuments = (): Promise<NormativeDoc[]> =>
  api.get('/documents').then((r) => r.data);

export const getDocument = (slug: string): Promise<NormativeDoc> =>
  api.get(`/documents/${encodeURIComponent(slug)}`).then((r) => r.data);

export const getHalls = (): Promise<Hall[]> =>
  api.get('/halls').then((r) => r.data);

export const getGallery = (): Promise<GalleryImage[]> =>
  api.get('/gallery').then((r) => r.data);

export const getReviews = (): Promise<ReviewsResponse> =>
  api.get('/reviews').then((r) => r.data);

export interface OrganizerRequestPayload {
  name: string;
  email: string;
  phone?: string;
  message?: string;
  consent: boolean;
  file?: File | null;
}

export const submitOrganizerRequest = async (payload: OrganizerRequestPayload): Promise<void> => {
  try {
    const form = new FormData();
    form.append('name', payload.name);
    form.append('email', payload.email);
    form.append('phone', payload.phone ?? '');
    form.append('message', payload.message ?? '');
    form.append('consent', String(payload.consent));
    if (payload.file) form.append('file', payload.file);
    await api.post('/organizers/request', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
};

// Admin Auth
export const adminLogin = (email: string, password: string) =>
  api.post('/admin/login', { email, password }).then((r) => {
    localStorage.setItem('admin_token', r.data.access_token);
    return r.data;
  });

export const adminLogout = () => {
  localStorage.removeItem('admin_token');
};

export const getMe = () =>
  api.get('/admin/me').then((r) => r.data);

export interface MediaLibraryItem {
  url: string;
  name: string;
  type: 'image' | 'video';
  size: number;
  created_at?: string;
}

// Admin CRUD
export const adminApi = {
  // Settings
  getSettings: () => api.get('/admin/settings').then((r) => r.data),
  updateSettings: (settings: { key: string; value_ru: string; value_en: string }[]) =>
    api.put('/admin/settings', { settings }).then((r) => r.data),

  // Events
  getEvents: () => api.get('/admin/events').then((r) => r.data),
  createEvent: (data: unknown) => api.post('/admin/events', data).then((r) => r.data),
  updateEvent: (id: number, data: unknown) => api.put(`/admin/events/${id}`, data).then((r) => r.data),
  deleteEvent: (id: number) => api.delete(`/admin/events/${id}`).then((r) => r.data),

  // News
  getNews: () => api.get('/admin/news').then((r) => r.data),
  createNews: (data: unknown) => api.post('/admin/news', data).then((r) => r.data),
  updateNews: (id: number, data: unknown) => api.put(`/admin/news/${id}`, data).then((r) => r.data),
  deleteNews: (id: number) => api.delete(`/admin/news/${id}`).then((r) => r.data),

  // Blog
  getBlog: () => api.get('/admin/blog').then((r) => r.data),
  createBlog: (data: unknown) => api.post('/admin/blog', data).then((r) => r.data),
  updateBlog: (id: number, data: unknown) => api.put(`/admin/blog/${id}`, data).then((r) => r.data),
  deleteBlog: (id: number) => api.delete(`/admin/blog/${id}`).then((r) => r.data),
  // Normative documents
  getDocuments: () => api.get('/admin/documents').then((r) => r.data),
  createDocument: (data: unknown) => api.post('/admin/documents', data).then((r) => r.data),
  updateDocument: (id: number, data: unknown) => api.put(`/admin/documents/${id}`, data).then((r) => r.data),
  deleteDocument: (id: number) => api.delete(`/admin/documents/${id}`).then((r) => r.data),

  // Halls
  getHalls: () => api.get('/admin/halls').then((r) => r.data),
  createHall: (data: unknown) => api.post('/admin/halls', data).then((r) => r.data),
  updateHall: (id: number, data: unknown) => api.put(`/admin/halls/${id}`, data).then((r) => r.data),
  deleteHall: (id: number) => api.delete(`/admin/halls/${id}`).then((r) => r.data),

  // Reviews (ручные отзывы)
  getReviews: () => api.get('/admin/reviews').then((r) => r.data),
  createReview: (data: unknown) => api.post('/admin/reviews', data).then((r) => r.data),
  updateReview: (id: number, data: unknown) => api.put(`/admin/reviews/${id}`, data).then((r) => r.data),
  deleteReview: (id: number) => api.delete(`/admin/reviews/${id}`).then((r) => r.data),

  // Gallery
  getGallery: () => api.get('/admin/gallery').then((r) => r.data),
  createGallery: (data: unknown) => api.post('/admin/gallery', data).then((r) => r.data),
  updateGallery: (id: number, data: unknown) => api.put(`/admin/gallery/${id}`, data).then((r) => r.data),
  deleteGallery: (id: number) => api.delete(`/admin/gallery/${id}`).then((r) => r.data),

  // Gallery categories (блоки-темы)
  getGalleryCategories: () => api.get('/admin/gallery-categories').then((r) => r.data),
  createGalleryCategory: (data: unknown) => api.post('/admin/gallery-categories', data).then((r) => r.data),
  updateGalleryCategory: (id: number, data: unknown) => api.put(`/admin/gallery-categories/${id}`, data).then((r) => r.data),
  deleteGalleryCategory: (id: number) => api.delete(`/admin/gallery-categories/${id}`).then((r) => r.data),

  // Partners
  getPartners: () => api.get('/admin/partners').then((r) => r.data),
  createPartner: (data: unknown) => api.post('/admin/partners', data).then((r) => r.data),
  updatePartner: (id: number, data: unknown) => api.put(`/admin/partners/${id}`, data).then((r) => r.data),
  deletePartner: (id: number) => api.delete(`/admin/partners/${id}`).then((r) => r.data),

  getMedia: (params: { q?: string; kind?: string; page?: number }) =>
    api.get<{ items: MediaLibraryItem[]; total: number }>('/admin/media', { params }).then((r) => r.data),

  // Upload
  uploadFile: async (file: File): Promise<string> => {
    try {
      if (file.type.startsWith('video/') || /\.(mp4|webm|ogg|mov|m4v|avi|mkv)$/i.test(file.name)) {
        const uploadId = crypto.randomUUID();
        const partBytes = 8 * 1024 * 1024;
        const totalParts = Math.ceil(file.size / partBytes);
        for (let partIndex = 0; partIndex < totalParts; partIndex += 1) {
          const form = new FormData();
          form.append('upload_id', uploadId);
          form.append('part_index', String(partIndex));
          form.append('file', file.slice(partIndex * partBytes, Math.min(file.size, (partIndex + 1) * partBytes)), file.name);
          await api.post('/admin/upload/video-part', form, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        }
        const finish = new FormData();
        finish.append('upload_id', uploadId);
        finish.append('filename', file.name);
        finish.append('content_type', file.type || 'application/octet-stream');
        finish.append('file_size', String(file.size));
        finish.append('total_parts', String(totalParts));
        const result = await api.post('/admin/upload/video-finish', finish, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        return result.data.url;
      }
      const form = new FormData();
      form.append('file', file);
      const r = await api.post('/admin/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return r.data.url;
    } catch (error) {
      throw new Error(extractApiErrorMessage(error));
    }
  },

  uploadImage: async (file: File): Promise<string> => {
    return adminApi.uploadFile(file);
  },

  // About — «Дом в кадрах» (scattered photos)
  getAboutPhotos: () => api.get('/admin/about/photos').then((r) => r.data),
  createAboutPhoto: (data: unknown) => api.post('/admin/about/photos', data).then((r) => r.data),
  updateAboutPhoto: (id: number, data: unknown) => api.put(`/admin/about/photos/${id}`, data).then((r) => r.data),
  deleteAboutPhoto: (id: number) => api.delete(`/admin/about/photos/${id}`).then((r) => r.data),

  // About — таймлайн (хронология)
  getAboutTimeline: () => api.get('/admin/about/timeline').then((r) => r.data),
  createAboutTimeline: (data: unknown) => api.post('/admin/about/timeline', data).then((r) => r.data),
  updateAboutTimeline: (id: number, data: unknown) => api.put(`/admin/about/timeline/${id}`, data).then((r) => r.data),
  deleteAboutTimeline: (id: number) => api.delete(`/admin/about/timeline/${id}`).then((r) => r.data),

  // Заявки с формы «Организаторам»
  getOrganizerRequests: () => api.get('/admin/organizer-requests').then((r) => r.data),
  updateOrganizerRequest: (id: number, data: unknown) =>
    api.put(`/admin/organizer-requests/${id}`, data).then((r) => r.data),
  deleteOrganizerRequest: (id: number) =>
    api.delete(`/admin/organizer-requests/${id}`).then((r) => r.data),

  changePassword: (current_password: string, new_password: string) =>
    api.post('/admin/change-password', { current_password, new_password }).then((r) => {
      // Смена пароля обесценивает все прежние токены, включая текущий.
      // Бэкенд сразу отдаёт новый — сохраняем, иначе следующий же запрос
      // получит 401 и выбросит администратора из панели.
      if (r.data?.access_token) localStorage.setItem('admin_token', r.data.access_token);
      return r.data;
    }),

  // Администраторы (только супер-админ)
  getAdmins: () => api.get('/admin/admins').then((r) => r.data),
  createAdmin: (email: string, password: string) =>
    api.post('/admin/admins', { email, password }).then((r) => r.data),
  resetAdminPassword: (id: number, password: string) =>
    api.post(`/admin/admins/${id}/reset-password`, { password }).then((r) => r.data),
  deleteAdmin: (id: number) => api.delete(`/admin/admins/${id}`).then((r) => r.data),
};
