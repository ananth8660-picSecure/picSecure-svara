import { Component, input } from '@angular/core';
import { MARK_BOTTOM, MARK_STOPS, MARK_TOP } from './svara-mark-paths';

export type MarkState = 'intro' | 'idle' | 'listening' | 'thinking' | 'speaking';
let seq = 0;

/**
 * The Svara mark, alive: two voice crescents that form the S (one speaks, one listens).
 *   intro      the crescents glide in from opposite corners, turn and lock into the S
 *   listening  they open and close with your voice (--level, 0…1) and breathe while you are silent
 *   thinking   the S turns, like a thought going round
 *   speaking   the crescents pulse in turn — one speaks, the other listens
 * Motion stops for people who ask for reduced motion (styles.scss).
 */
@Component({selector:'svara-mark',standalone:true,host:{'[class]':"'svara-mark is-'+state()",'[style.width.px]':'size()','[style.height.px]':'size()','aria-hidden':'true'},template:`
<svg viewBox="0 0 1024 1024" width="100%" height="100%">
 <defs><linearGradient [attr.id]="gid" gradientUnits="userSpaceOnUse" x1="205" y1="0" x2="819" y2="1024">
  @for(s of stops;track s[0]){<stop [attr.offset]="s[0]" [attr.stop-color]="s[1]"/>}</linearGradient></defs>
 <g class="m-all"><path class="m-top" [attr.d]="top" [attr.fill]="'url(#'+gid+')'"/><path class="m-bottom" [attr.d]="bottom" [attr.fill]="'url(#'+gid+')'"/></g>
</svg>`})
export class SvaraMarkComponent {
 readonly state=input<MarkState>('idle');
 readonly size=input(48);
 readonly gid='svara-mark-g'+(++seq);
 readonly top=MARK_TOP;readonly bottom=MARK_BOTTOM;readonly stops=MARK_STOPS;
}
