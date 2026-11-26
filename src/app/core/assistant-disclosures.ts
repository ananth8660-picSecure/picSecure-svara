import { LEGAL_TEXT } from './legal-content';
/** English views of the Trust Center content, used for spoken answers. Same source as the screens (legal-content.ts). */
const EN = LEGAL_TEXT.en;
export const CAPABILITIES = EN.capabilities;
export const FAQ = EN.questions.map(([q, a]) => ({ q, a }));
export const PRIVACY = EN.privacySections;
export const TERMS = EN.termsSections;
