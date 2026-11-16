import LegalDocument from '../components/LegalDocument';
import { useSite } from '../context/SiteContext';
import { useLegalText } from '../lib/legal';

export default function PrivacyPolicy() {
  const { lang, t, tx } = useSite();
  const legal = useLegalText('privacy_body');

  const title = tx('privacy_title');
  const body = legal === null ? '' : (legal[lang] || legal.ru) || (lang === 'ru'
    ? 'Текст-заглушка. Замените на утверждённую редакцию политики конфиденциальности.\n\nЗдесь указываются цели и правовые основания обработки персональных данных, сроки хранения, права субъектов и порядок обращений.'
    : 'This is a placeholder privacy policy text. Replace with the final document approved by legal counsel.\n\nIt should describe personal data processing, retention, user rights, and contact for data requests.');

  return <LegalDocument title={title} body={body} path="privacy-policy" lang={lang} />;
}
