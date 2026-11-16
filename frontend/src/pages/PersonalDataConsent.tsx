import LegalDocument from '../components/LegalDocument';
import { useSite } from '../context/SiteContext';
import { useLegalText } from '../lib/legal';
import { CONSENT_BODY_RU, CONSENT_BODY_EN } from '../lib/legalTexts';

export default function PersonalDataConsent() {
  const { lang, t, tx } = useSite();
  const legal = useLegalText('consent_body');

  const title = tx('consent_title');
  const body = legal === null ? '' : (legal[lang] || legal.ru) || (lang === 'ru' ? CONSENT_BODY_RU : CONSENT_BODY_EN);

  return <LegalDocument title={title} body={body} path="personal-data-consent" lang={lang} />;
}
