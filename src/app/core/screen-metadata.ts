import { SCREENS } from './navigation';
/** Static, non-personal metadata: no network calls and no message/location content. */
export interface ScreenMetadata { path:string; title:string; description:string; keywords:string[]; offline:boolean; }
const OFFLINE = new Set(['home','device-control','permissions','voice-recorder','recordings','automations','app-manager','wake-word','voice-profiles','languages','privacy','settings','activity','personalization','welcome','help']);
export const SCREEN_METADATA: readonly ScreenMetadata[] = SCREENS.map(s=>({
 path:s.path, title:s.title, description:`PicSecure Svara ${s.title} — privacy-first personal assistant`,
 keywords:[s.title.toLowerCase(),'svara','assistant'],offline:OFFLINE.has(s.path)
}));
export function metadataFor(path:string):ScreenMetadata|undefined{return SCREEN_METADATA.find(s=>s.path===path);}
