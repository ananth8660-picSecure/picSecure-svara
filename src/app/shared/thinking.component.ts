import { Component, inject, input } from '@angular/core';
import { UiLanguageService } from '../core/ui-language.service';
import { SvaraMarkComponent } from './svara-mark.component';

/**
 * "Svara is thinking": Svara's own two-crescent mark turning and breathing, the words shimmering and three dots
 * rising in turn — one calm line, no step-by-step chatter. Motion stops for people who ask for reduced motion.
 */
@Component({selector:'svara-thinking',standalone:true,imports:[SvaraMarkComponent],template:`
<span class="thinking" [class.compact]="compact()" role="status" aria-live="polite">
 <span class="think-mark" aria-hidden="true"><svara-mark state="thinking" [size]="compact()?22:30"/></span>
 <span class="think-text">{{t().thinkingSvara}}<span class="think-dots" aria-hidden="true"><i></i><i></i><i></i></span></span>
</span>`})
export class ThinkingComponent {
 readonly compact=input(false);
 readonly t=inject(UiLanguageService).ui;
}
