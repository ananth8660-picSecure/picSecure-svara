import type { IconName } from '../shared/icon.component';
import type { UiText } from './ui-text';

export interface NavItem { path: string; icon: IconName; label: keyof UiText; short?: keyof UiText }

/** Five primary destinations: bottom tab bar on phones, top of the sidebar on wide screens. */
export const PRIMARY_NAV: readonly NavItem[] = [
  { path: '/home', icon: 'assistant', label: 'navAssistant' },
  { path: '/messages', icon: 'message', label: 'navMessages', short: 'navMessagesShort' },
  { path: '/automations', icon: 'bell', label: 'navReminders' },
  { path: '/recordings', icon: 'recordings', label: 'navRecordings' },
  { path: '/settings', icon: 'settings', label: 'navSettings' }
];

export const SECONDARY_NAV: readonly NavItem[] = [
  { path: '/activity', icon: 'history', label: 'navActivity' },
  { path: '/help', icon: 'help', label: 'navHelp' },
  { path: '/profile', icon: 'user', label: 'navProfile' },
  { path: '/about', icon: 'info', label: 'navAbout' }
];

export const LEGAL_NAV: readonly NavItem[] = [
  { path: '/capabilities', icon: 'sparkle', label: 'navCapabilities' },
  { path: '/faq', icon: 'help', label: 'navFaq' },
  { path: '/privacy-policy', icon: 'shield', label: 'navPrivacy' },
  { path: '/terms', icon: 'file', label: 'navTerms' }
];
