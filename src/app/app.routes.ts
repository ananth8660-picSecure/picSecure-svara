import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { SCREENS } from './core/navigation';
import { metadataFor } from './core/screen-metadata';
import { PreferencesService } from './core/preferences.service';
import type { UiText } from './core/ui-text';

/** First launch shows onboarding once; afterwards Home opens directly. */
const onboardingDone = () => inject(PreferencesService).onboarded() || inject(Router).parseUrl('/welcome');

const FEATURES: Record<string, { titleKey: keyof UiText; load: () => Promise<any> }> = {
  home: { titleKey: 'navAssistant', load: () => import('./features/assistant.component').then(m => m.AssistantComponent) },
  messages: { titleKey: 'navMessages', load: () => import('./features/messages.component').then(m => m.MessagesComponent) },
  automations: { titleKey: 'navReminders', load: () => import('./features/reminders.component').then(m => m.RemindersComponent) },
  recordings: { titleKey: 'navRecordings', load: () => import('./features/recordings.component').then(m => m.RecordingsComponent) },
  settings: { titleKey: 'navSettings', load: () => import('./features/settings.component').then(m => m.SettingsComponent) },
  activity: { titleKey: 'navActivity', load: () => import('./features/activity.component').then(m => m.ActivityComponent) },
  'wake-word': { titleKey: 'heySvara', load: () => import('./features/wake.component').then(m => m.WakeComponent) },
  'voice-profiles': { titleKey: 'voiceId', load: () => import('./features/voice-id.component').then(m => m.VoiceIdComponent) },
  help: { titleKey: 'navHelp', load: () => import('./features/help.component').then(m => m.HelpComponent) },
  welcome: { titleKey: 'obWelcomeTitle', load: () => import('./features/onboarding.component').then(m => m.OnboardingComponent) }
};

const ACCOUNT_TITLES: Record<string, keyof UiText> = { profile: 'navProfile', about: 'navAbout' };
const TRUST_TITLES: Record<string, keyof UiText> = { capabilities: 'navCapabilities', faq: 'navFaq', 'privacy-policy': 'navPrivacy', terms: 'navTerms' };

export const routes: Routes = [
 ...(['profile','about'] as const).map(path=>({path,loadComponent:()=>import('./features/account-pages.component').then(m=>m.AccountPagesComponent),data:{page:path,titleKey:ACCOUNT_TITLES[path]}})),
 ...(['capabilities','faq','privacy-policy','terms'] as const).map(path=>({path,loadComponent:()=>import('./features/disclosures.component').then(m=>m.DisclosuresComponent),data:{page:path==='privacy-policy'?'privacy':path,titleKey:TRUST_TITLES[path]}})),
 ...SCREENS.map(s => s.redirect
   ? { path: s.path, redirectTo: '/' + s.redirect }
   : { path: s.path, loadComponent: FEATURES[s.path].load, canActivate: s.path === 'home' ? [onboardingDone] : [], data: { screen: s.path, titleKey: FEATURES[s.path].titleKey, meta: metadataFor(s.path) } }),
 {path:'',pathMatch:'full',redirectTo:'home'}, {path:'**',redirectTo:'home'} ];
