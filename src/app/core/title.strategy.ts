import { Injectable, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { UiLanguageService } from './ui-language.service';
import type { UiText } from './ui-text';

/** Page titles in the chosen UI language, e.g. "Reminders · Svara"; updates when the language changes. */
@Injectable({ providedIn: 'root' })
export class SvaraTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly lang = inject(UiLanguageService);
  private key: keyof UiText | null = null;
  constructor() { super(); effect(() => this.apply(this.lang.ui())); }
  override updateTitle(snapshot: RouterStateSnapshot): void {
    let route = snapshot.root;
    while (route.firstChild) route = route.firstChild;
    this.key = (route.data['titleKey'] as keyof UiText | undefined) ?? null;
    this.apply(this.lang.ui());
  }
  private apply(text: UiText): void { this.title.setTitle(this.key ? `${text[this.key]} · Svara` : 'PicSecure Svara'); }
}
