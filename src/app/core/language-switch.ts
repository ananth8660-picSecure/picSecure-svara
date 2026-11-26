export type SvaraLanguage = 'English' | 'Hindi' | 'Telugu';
export const SPEECH_LOCALES: Record<SvaraLanguage,string> = {English:'en-IN',Hindi:'hi-IN',Telugu:'te-IN'};
export function parseLanguageSwitch(command:string):SvaraLanguage|null {
 const text=command.normalize('NFKC').trim().toLowerCase().replace(/[.,!?]/g,'').replace(/^(?:hey\s+)?svara[,\s]*/i,'');
 // Spoken Telugu/Hindi in Latin letters too ("telugu lo matladu", "hindi mein bolo"), but only as a short command, so
 // "Hyderabad gurinchi telugu lo cheppu" stays a question.
 const short=text.split(/\s+/).length<=5;
 const isSwitch=/(?:change|switch|set|select|choose|speak|talk|language|భాష|మార్చు|మాట్లాడు|బదులు ఇవ్వు|बदलो|बदलें|भाषा|बोलो|में बात)/i.test(text)
  ||(short&&/\b(?:matladu|maatladu|matlade|matladandi|maatladandi|matlaadu|lo cheppu|lo chepu|lo reply|lo answer|mein bolo|me bolo|mein baat|me baat|baat karo|bolna)\b/i.test(text));
 if(!isSwitch)return null;
 if(/(?:telugu|తెలుగు|तेलुगु)/i.test(text))return 'Telugu';
 if(/(?:hindi|हिंदी|हिन्दी|హిందీ)/i.test(text))return 'Hindi';
 if(/(?:english|इंग्लिश|अंग्रेजी|ఇంగ్లీష్)/i.test(text))return 'English';
 return null;
}
