/** Deterministic, network-free intent parsing. No user content is persisted here. */
export type OfflineIntent =
 | {type:'wake'} | {type:'time'} | {type:'date'}
 | {type:'reject-and-message';number?:string;message?:string} | {type:'dial';number:string} | {type:'call-clarify'}
 | {type:'alarm';command:string} | {type:'settings';section:string}
 | {type:'maps';destination:string} | {type:'maps-clarify'}
 | {type:'cancel'} | {type:'offline-help'} | {type:'battery-help'} | {type:'alarm-list'} | {type:'alarm-cancel'} | {type:'unknown'};
export function parseOfflineIntent(input:string):OfflineIntent {
 const q=input.trim().toLowerCase().replace(/[.,!?]+$/,'').replace(/^(?:(?:hey|hi|ok|okay)\s+)?(?:svara|swara|svaraa)[,\s]+/,'').replace(/^(?:హే\s*)?స్వరా[,\s]+/,'').replace(/^(?:हे\s*)?स्वरा[,\s]+/,'');
 if(q==='' || /^(?:(?:hey|hi|ok|okay)\s+)?(?:svara|swara|svaraa)$|^(?:హే\s*)?స్వరా?$|^(?:हे\s*)?स्वरा?$/.test(q))return {type:'wake'};
 if(/^(cancel|never mind|nevermind|stop|వద్దు|రద్దు|रद्द करो)$/.test(q))return {type:'cancel'};
 // Never report an incoming call as rejected: that needs a user-approved default dialer.
 if(/(?:call\s*(?:cut|reject|decline|end|disconnect)|(?:cut|reject|decline|end)\s*(?:the\s*)?call).*(?:message|sms|text|మెసేజ్|సందేశ)|(?:కాల్\s*(?:కట్|రిజెక్ట్)|ఫోన్\s*పెట్టు).*(?:మెసేజ్|సందేశం)|(?:कॉल\s*(?:काटो|काट|रिजेक्ट)|फोन\s*काटो).*(?:मैसेज|संदेश)/i.test(q)) {
   const number=q.match(/(?:\+?\d[\d\s()-]{5,}\d)/)?.[0].replace(/[^\d+]/g,'')||'';
   const messageMatch=q.match(/(?:saying|say|with message|message as|sms as|మెసేజ్ గా|मैसेज में)\s*[:\-]?\s*[\"“']?(.+?)[\"”']?$/i);
   const custom=messageMatch?.[1]?.trim().replace(/[\"“”']+$/,'').trim();
   return {type:'reject-and-message',...( /^\+?\d{7,15}$/.test(number)?{number}:{}),...(custom&&custom.length<=300?{message:custom}:{})};
 }
 if(/\b(list|show|what are|my|upcoming)\b.*\balarms?\b|అలారాలు చూపించు|అలారాలు చూపించండి|నా రిమైండర్లు|अलार्म दिखाओ|मेरे रिमाइंडर/.test(q))return {type:'alarm-list'};
 if(/\b(cancel|delete|remove|stop)\b.*\balarms?\b|అలారం రద్దు|రిమైండర్ రద్దు|अलार्म हटाओ|रिमाइंडर रद्द/.test(q))return {type:'alarm-cancel'};
 if(/\b(alarm|reminder)\b|అలారం|రిమైండర్|గుర్తు చేయి|अलार्म|रिमाइंडर|याद दिलाओ/.test(q))return {type:'alarm',command:input};
 if(/\b(what(?:'s| is)? the time|what time is it|current time|tell me the time|time now)\b|సమయం|టైమ్ ఎంత|ఎన్ని గంటలు|समय|कितने बजे|वक्त बताओ/.test(q))return {type:'time'};
 if(/\b(today(?:['’]s)? date|what(?:['’]s| is)? the date|current date)\b|తేదీ|ఈరోజు ఏ తేదీ|तारीख|आज कौन सी तारीख/.test(q))return {type:'date'};
 // A call only when "call/dial/phone" is the action ("call 98…", "phone cheyyi", "dial …") — "iPhone 70", "Samsung
 // phone kavali" or "my phone is slow" are not calls.
 if(!/\b(?:i ?phone|smart ?phones?|phones? (?:kavali|kaavali|chahiye|price|under|cover|case))\b/.test(q)&&(/^(?:please |pls )?(?:call|dial|phone)\b|^(?:make|place) a call\b|\b(?:call|phone|fone)\s*(?:chey(?:i|yi|yandi|y)?|cheyu|karo|kar do|kijiye|lagao|lagado|lagaiye)\b|\b(?:ki|ku|ko)\s+(?:call|phone)\b/.test(q)||/కాల్\s*చేయి|కాల్\s*చెయ్యి|ఫోన్\s*చేయి|कॉल\s*करो|फोन\s*लगाओ/.test(q))){
   const number=q.match(/(?:\+?\d[\d\s()-]{5,}\d)/)?.[0].replace(/[^\d+]/g,'')||'';
   return number && /^\+?\d{7,15}$/.test(number)?{type:'dial',number}:{type:'call-clarify'};
 }
 if(/^(?:navigate to|directions to|route to|map of|maps to|take me to|go to|నావిగేట్|దారి చూపించు|దారి చూపు|రూట్|रास्ता दिखाओ|नेविगेट करो)(?:\s+|$)/.test(q)) {
   const destination=q.replace(/^(?:navigate to|directions to|route to|map of|maps to|take me to|go to|నావిగేట్|దారి చూపించు|దారి చూపు|రూట్|रास्ता दिखाओ|नेविगेट करो)\s*/, '').trim();
   return destination && destination.length<=120 ? {type:'maps',destination} : {type:'maps-clarify'};
 }
 if(/\b(wifi|wi-fi|bluetooth|settings|brightness|airplane mode)\b/.test(q))return {type:'settings',section:q};
 if(/\b(battery|charge level|power remaining)\b|బ్యాటరీ|बैटरी/.test(q))return {type:'battery-help'};
 if(/\b(offline|no internet|without internet)\b|ఇంటర్నెట్ లేదు|इंटरनेट नहीं/.test(q))return {type:'offline-help'};
 return {type:'unknown'};
}
