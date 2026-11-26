import {Component,inject} from '@angular/core';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {LEGAL_TEXT} from '../core/legal-content';
import {LEGAL} from '../core/legal-entity';
import {IconComponent} from '../shared/icon.component';
import {UiLanguageService} from '../core/ui-language.service';
@Component({standalone:true,imports:[RouterLink,IconComponent],template:`
<section class="screen-content disclosures"><div class="page-heading"><div><div class="eyebrow">SVARA · TRUST CENTER</div><h1>{{title()}}</h1></div><label class="account-label" for="legal-language">{{lang.content().language}} <select id="legal-language" class="account-input" [value]="lang.language()" (change)="lang.set($any($event.target).value)"><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select></label></div>
<div class="legal-intro"><span class="legal-kicker">PICSECURE SVARA · TRUST & SUPPORT</span><p>{{intro()}}</p><div class="legal-meta"><span>{{legal().meta}}</span><span>English · తెలుగు · हिन्दी</span><a [href]="'mailto:'+email">{{email}}</a></div></div>
<div class="disclosure-tabs"><a routerLink="/about">{{lang.content().about}}</a><a routerLink="/faq">{{lang.content().faq}}</a><a routerLink="/privacy-policy">{{lang.content().privacy}}</a><a routerLink="/terms">{{lang.content().terms}}</a></div>
@if(page()==='capabilities'){<div class="feature-grid">@for(c of legal().capabilities;track c.name){<article class="feature-card"><span class="feature-status" [class.ok]="c.state==='Available'" [class.soon]="c.state==='Coming soon'">{{legal().states[c.state]}}</span><h3>{{c.name}}</h3><p>{{c.detail}}</p></article>}</div>}
@else if(page()==='faq'){<div class="faq-stack"><div class="legal-section-label">{{lang.content().faq}} · {{legal().questions.length}}</div>@for(item of legal().questions;track item[0];let i=$index){<details class="glass-card faq-item" [open]="i===0"><summary><span class="faq-index">{{i+1 < 10 ? '0'+(i+1) : i+1}}</span><span>{{item[0]}}</span><svara-icon class="faq-chevron" name="chevronRight" [size]="18"/></summary><p>{{item[1]}}</p></details>}</div>}
@else{<div class="legal-stack">@for(item of sections();track item[0]){<section class="glass-card legal-section"><h2>{{item[0]}}</h2><p>{{item[1]}}</p></section>}</div>}
</section>`})
export class DisclosuresComponent {
 private route=inject(ActivatedRoute);readonly lang=inject(UiLanguageService);readonly email=LEGAL.email;
 legal(){return LEGAL_TEXT[this.lang.language()];}
 page(){return this.route.snapshot.data['page'] as string;}
 title(){const t=this.lang.content();return ({capabilities:t.capabilities,faq:t.faq,privacy:t.privacy,terms:t.terms} as Record<string,string>)[this.page()]||t.faq;}
 intro(){const page=this.page();const l=this.lang.language();const content={en:{faq:'Straight answers to common questions about Svara, privacy, calls and voice commands.',privacy:'Understand what information Svara uses, which permissions it needs and the choices available to you.',terms:'Important information about using Svara safely, responsibly and with realistic expectations.'},te:{faq:'స్వర వినియోగం, గోప్యత, కాల్స్, వాయిస్ ఆదేశాలపై సాధారణ ప్రశ్నలకు సులభమైన సమాధానాలు.',privacy:'స్వర ఏ సమాచారం ఉపయోగిస్తుంది, ఏ అనుమతులు అవసరం, మీకు ఉన్న ఎంపికలు ఏమిటో తెలుసుకోండి.',terms:'స్వరను సురక్షితంగా, బాధ్యతగా ఉపయోగించడానికి ముఖ్యమైన సమాచారం.'},hi:{faq:'स्वरा, गोपनीयता, कॉल और वॉइस कमांड से जुड़े सामान्य सवालों के सरल जवाब।',privacy:'जानें स्वरा कौन-सी जानकारी उपयोग करता है, कौन-सी अनुमतियाँ चाहिए और आपके विकल्प क्या हैं।',terms:'स्वरा को सुरक्षित और जिम्मेदारी से इस्तेमाल करने की महत्वपूर्ण जानकारी।'}};return content[l][page as 'faq'|'privacy'|'terms']||'';}
 sections(){const t=this.legal();return this.page()==='privacy'?t.privacySections:t.termsSections;}
}
