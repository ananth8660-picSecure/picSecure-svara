import { Capacitor, registerPlugin } from '@capacitor/core';
import { svaraAndroid } from './android-bridge';
import { effect, Injectable, signal, inject, OnDestroy } from '@angular/core';
import { PreferencesService } from './preferences.service';
import { AlarmsService } from './alarms.service';
import { parseAlarmCommand } from './alarm-parser';
import { parseOfflineIntent } from './offline-intents';
import { parseLanguageSwitch, SPEECH_LOCALES, SvaraLanguage } from './language-switch';
import { SvaraVoice, type SpeakerResult, type SvaraVoiceLanguage } from '@picsecure/svara-voice';
import { SYSTEM, HELP, detectLang, normalize, yesNo, type Lang } from '@picsecure/svara-sdk';
import { SvaraCoreService } from './svara-core.service';
import { WakeService } from './wake.service';
import { DESKTOP } from './platform';
import { DeviceAuthService } from './device-auth.service';
import { localizeReply } from './reply-i18n';
import type { Trip } from './geo';
import { CRISIS_HELP, NO_SOURCE, REFUSE_EXPLICIT, asksForSource, asksInternals, isCrime, isExplicit, selfHarm, songRequest, mediaTopic } from './answer-guard';
import { SearchKeyService } from './search-key.service';
import { AnswerCache } from './answer-cache';
import { WEB_APPS, WINDOWS_URIS, parseDeviceCommand, followUpCommand, dc, cleanNotice, WINDOWS_APPS, APP_ALIASES, type DeviceCommand } from './device-control';
import { contactQueries, nameMatch } from './translit';
import { FOLLOW_UP, answerLang, askAi, hasAi, isMarkdown, plainText, type AiAnswer } from './ai';
import { panchangamAsk } from './panchangam-ask';
import { placeOf } from './geo-place';
import { UiLanguageService } from './ui-language.service';
import { asksWhoIAm, introName } from './people-intro';
const VOICE_CODE={English:'en',Telugu:'te',Hindi:'hi'} as const;
/** Commands anyone near the phone may use; everything else needs the owner's voice once Voice ID is set up. */
const LANG_NAME:Record<Lang,SvaraLanguage>={en:'English',te:'Telugu',hi:'Hindi'};
const NO_AI:Record<Lang,string>={en:'For general questions, turn on “Online answers” in Settings.',te:'సాధారణ ప్రశ్నల కోసం సెట్టింగ్‌లలో “ఆన్‌లైన్ సమాధానాలు” ఆన్ చేయండి.',hi:'सामान्य सवालों के लिए सेटिंग्स में “ऑनलाइन जवाब” चालू करें.'};
const OFFLINE:Record<Lang,string>={en:'Ask general questions like “who is Abdul Kalam” when you’re online.',te:'“అబ్దుల్ కలాం ఎవరు” లాంటి సాధారణ ప్రశ్నలు ఇంటర్నెట్ ఉన్నప్పుడు అడగండి.',hi:'“अब्दुल कलाम कौन थे” जैसे सामान्य सवाल इंटरनेट होने पर पूछें.'};
const PACK_LANG:Record<Lang,Record<Lang,string>>={en:{en:'English',te:'Telugu',hi:'Hindi'},te:{en:'ఇంగ్లీష్',te:'తెలుగు',hi:'హిందీ'},hi:{en:'अंग्रेज़ी',te:'तेलुगु',hi:'हिंदी'}};
const PACK_TEXT:Record<'downloading'|'ready'|'wifi'|'failed'|'notInApk',Record<Lang,string>>={
 downloading:{en:'Downloading the {lang} offline voice… {n}%',te:'{lang} ఆఫ్‌లైన్ వాయిస్ డౌన్‌లోడ్ అవుతోంది… {n}%',hi:'{lang} ऑफ़लाइन आवाज़ डाउनलोड हो रही है… {n}%'},
 ready:{en:'The {lang} offline voice is ready. Go ahead.',te:'{lang} ఆఫ్‌లైన్ వాయిస్ సిద్ధం. చెప్పండి.',hi:'{lang} ऑफ़लाइन आवाज़ तैयार है. बोलिए.'},
 wifi:{en:'Connect to Wi-Fi to download the {lang} offline voice, then try again.',te:'{lang} ఆఫ్‌లైన్ వాయిస్ డౌన్‌లోడ్ కోసం Wi-Fiకి కనెక్ట్ అయి మళ్లీ ప్రయత్నించండి.',hi:'{lang} ऑफ़लाइन आवाज़ डाउनलोड करने के लिए Wi-Fi से जुड़ें, फिर दोबारा कोशिश करें.'},
 failed:{en:'Couldn’t download the {lang} offline voice. Check the internet and try again.',te:'{lang} ఆఫ్‌లైన్ వాయిస్ డౌన్‌లోడ్ కాలేదు. ఇంటర్నెట్ చూసి మళ్లీ ప్రయత్నించండి.',hi:'{lang} ऑफ़लाइन आवाज़ डाउनलोड नहीं हुई. इंटरनेट देखकर दोबारा कोशिश करें.'},
 notInApk:{en:'This test APK was built without the {lang} offline voice. Rebuild it with all languages (npm run android:apk) or install Svara from Google Play.',te:'ఈ టెస్ట్ APK {lang} ఆఫ్‌లైన్ వాయిస్ లేకుండా బిల్డ్ చేశారు. అన్ని భాషలతో మళ్లీ బిల్డ్ చేయండి (npm run android:apk) లేదా Google Play నుండి ఇన్‌స్టాల్ చేయండి.',hi:'यह टेस्ट APK {lang} ऑफ़लाइन आवाज़ के बिना बना है. सभी भाषाओं के साथ फिर बनाएँ (npm run android:apk) या Google Play से इंस्टॉल करें.'}
};
/** Where the phone is, once, only for "how far is X" (asks for location permission the first time). Null if refused/slow. */
const hereNow=():Promise<{lat:number;lng:number}|null>=>new Promise(res=>{
 if(typeof navigator==='undefined'||!navigator.geolocation){res(null);return;}
 navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lng:p.coords.longitude}),()=>res(null),{enableHighAccuracy:false,timeout:10000,maximumAge:600000});
});
const LEARN:Record<Lang,string>={en:'To learn {name}, start with the guide below, then practise with small examples every day.',te:'{name} నేర్చుకోవడానికి కింద ఉన్న గైడ్‌తో మొదలుపెట్టండి, తర్వాత రోజూ చిన్న చిన్న ఉదాహరణలతో ప్రాక్టీస్ చేయండి.',hi:'{name} सीखने के लिए नीचे दी गई गाइड से शुरू करें, फिर रोज़ छोटे-छोटे उदाहरणों से अभ्यास करें.'};
const LOOKING:Record<Lang,string>={en:'Let me check…',te:'చూసి చెబుతాను…',hi:'देखकर बताती हूँ…'};
/** A spoken contact name: 1–4 words, no digits beyond a number, no request/question words, not a device command. */
const looksLikeName=(t:string)=>{const q=t.trim().replace(/[.!?।]+$/u,'');const w=q.split(/\s+/).filter(Boolean);
 return w.length>=1&&w.length<=4&&!/\d/.test(q)&&!/\b(?:kavali|kaavali|chahiye|want|need|buy|price|what|who|how|why|when|where|is|are|can|show|open|play|set|turn|tell|notifications?|mobiles?|phones?|iphone|laptop)\b|కావాలి|ఏమిటి|ఎలా|ఎందుకు|चाहिए|क्या|कैसे/iu.test(q)&&!parseDeviceCommand(q);};
/** People who introduce themselves ("Hey Svara, this is Ananth"): Svara learns their voice and greets them by name. */
const PEOPLE_TEXT:Record<'start'|'more'|'last'|'again'|'done'|'gaveUp'|'failed'|'noModel'|'onlyPhone'|'youAre'|'unknown'|'wake',Record<Lang,string>>={
 start:{en:'Hi {name}! Let me learn your voice. After each beep, say any short sentence — like what you did today.',te:'హాయ్ {name}! మీ గొంతు నేర్చుకుంటాను. ప్రతి బీప్ తర్వాత ఏదైనా చిన్న వాక్యం చెప్పండి — ఈరోజు ఏం చేశారో లాంటిది.',hi:'नमस्ते {name}! मैं आपकी आवाज़ सीखती हूँ. हर बीप के बाद कोई छोटा वाक्य बोलिए — जैसे आज आपने क्या किया.'},
 more:{en:'Good. Once more.',te:'బాగుంది. ఇంకోసారి.',hi:'बढ़िया. एक बार और.'},
 last:{en:'One last time.',te:'చివరిసారి.',hi:'आख़िरी बार.'},
 again:{en:'I didn’t get that clearly. Please say it again.',te:'సరిగ్గా వినపడలేదు. మళ్లీ చెప్పండి.',hi:'साफ़ सुनाई नहीं दिया. कृपया दोबारा बोलिए.'},
 done:{en:'Done, {name}! I’ll know your voice now — next time you say “Hey Svara” I’ll answer you by name.',te:'అయింది {name}! ఇప్పుడు మీ గొంతు గుర్తుపడతాను — ఇకపై “Hey Svara” అంటే మీ పేరుతో పలుకుతాను.',hi:'हो गया {name}! अब मैं आपकी आवाज़ पहचानूँगी — अगली बार “Hey Svara” कहेंगे तो आपके नाम से जवाब दूँगी.'},
 gaveUp:{en:'I couldn’t learn your voice this time. Let’s try again later in a quieter place.',te:'ఈసారి మీ గొంతు నేర్చుకోలేకపోయాను. కాస్త నిశ్శబ్దంగా ఉన్నచోట మళ్లీ ప్రయత్నిద్దాం.',hi:'इस बार आपकी आवाज़ नहीं सीख पाई. बाद में किसी शांत जगह फिर कोशिश करते हैं.'},
 failed:{en:'Sorry, I couldn’t save your voice. Please try again.',te:'క్షమించండి, మీ గొంతు సేవ్ చేయలేకపోయాను. మళ్లీ ప్రయత్నించండి.',hi:'माफ़ कीजिए, आपकी आवाज़ सेव नहीं हो पाई. फिर कोशिश करें.'},
 noModel:{en:'To recognise voices I need the Voice ID model, which isn’t on this phone yet.',te:'గొంతులు గుర్తుపట్టడానికి Voice ID మోడల్ కావాలి, అది ఈ ఫోన్‌లో ఇంకా లేదు.',hi:'आवाज़ पहचानने के लिए Voice ID मॉडल चाहिए, जो इस फ़ोन पर अभी नहीं है.'},
 onlyPhone:{en:'I can learn voices in the Android app.',te:'గొంతులు నేర్చుకోవడం Android యాప్‌లో మాత్రమే.',hi:'आवाज़ें सीखना सिर्फ़ Android ऐप में होता है.'},
 youAre:{en:'You sound like {name}.',te:'మీరు {name} లా వినిపిస్తున్నారు.',hi:'आप {name} जैसे सुनाई दे रहे हैं.'},
 unknown:{en:'I don’t know your voice yet. Say “this is” and your name, and I’ll remember you.',te:'మీ గొంతు నాకు ఇంకా తెలియదు. “నా పేరు” అని మీ పేరు చెప్పండి, గుర్తుపెట్టుకుంటాను.',hi:'मैं अभी आपकी आवाज़ नहीं जानती. “मेरा नाम” कहकर अपना नाम बताइए, मैं याद रखूँगी.'},
 wake:{en:'Yes, {name}? I’m listening.',te:'చెప్పండి {name}, నేను వింటున్నాను.',hi:'जी {name}, बोलिए — मैं सुन रही हूँ.'},
};
/** Spoken instead of a beep when Svara starts listening, and what it says if nothing is said within 10 seconds. */
/** Browser speech-recognition problems, in the user's language (web / Windows). */
const WEB_MIC_TEXT:Record<Lang,{denied:string;network:string;noSpeech:string;noMic:string;other:string}>={
 en:{denied:'Microphone permission is off. Allow the microphone for this site in the browser settings.',network:'Voice on this browser needs internet. Typed questions still work.',noSpeech:'I didn’t hear anything. Check the microphone and try again.',noMic:'No microphone found. Connect one and try again.',other:'Voice didn’t start. Tap the mic and try again.'},
 te:{denied:'మైక్రోఫోన్ అనుమతి ఆఫ్‌లో ఉంది. బ్రౌజర్ సెట్టింగ్స్‌లో ఈ సైట్‌కి మైక్ అనుమతి ఇవ్వండి.',network:'ఈ బ్రౌజర్‌లో వాయిస్‌కి ఇంటర్నెట్ కావాలి. టైప్ చేసిన ప్రశ్నలు పనిచేస్తాయి.',noSpeech:'ఏమీ వినిపించలేదు. మైక్ చూసి మళ్లీ ప్రయత్నించండి.',noMic:'మైక్రోఫోన్ కనబడలేదు. కనెక్ట్ చేసి మళ్లీ ప్రయత్నించండి.',other:'వాయిస్ మొదలవలేదు. మైక్ నొక్కి మళ్లీ ప్రయత్నించండి.'},
 hi:{denied:'माइक्रोफ़ोन की अनुमति बंद है. ब्राउज़र सेटिंग्स में इस साइट को माइक की अनुमति दें.',network:'इस ब्राउज़र में आवाज़ के लिए इंटरनेट चाहिए. टाइप किए सवाल चलते हैं.',noSpeech:'कुछ सुनाई नहीं दिया. माइक देखकर फिर कोशिश करें.',noMic:'माइक्रोफ़ोन नहीं मिला. जोड़कर फिर कोशिश करें.',other:'आवाज़ शुरू नहीं हुई. माइक दबाकर फिर कोशिश करें.'}};
const POPUP_TITLE={listening:{en:'Listening…',te:'వింటున్నాను…',hi:'सुन रहा हूँ…'} as Record<Lang,string>,thinking:{en:'Thinking…',te:'ఆలోచిస్తున్నాను…',hi:'सोच रहा हूँ…'} as Record<Lang,string>};
const QUIET_TEXT:Record<Lang,string>={en:'Okay, I’ll stop. Say “Hey Svara” when you need me.',te:'సరే, ఆపేస్తున్నాను. అవసరమైనప్పుడు “హే స్వర” అని పిలవండి.',hi:'ठीक है, रुक रहा हूँ. ज़रूरत हो तो “हे स्वरा” बोलिए.'};
const LISTENING:Record<'prompt'|'stopped'|'stoppedShort',Record<Lang,string>>={
 prompt:{en:'Yes? I’m listening.',te:'చెప్పండి, నేను వింటున్నాను.',hi:'जी, बोलिए — मैं सुन रही हूँ.'},
 stopped:{en:'I didn’t hear anything, so I’ve stopped listening. Tap the mic or say “Hey Svara” when you need me.',te:'ఏమీ వినపడలేదు, అందుకే వినడం ఆపేశాను. అవసరమైతే మైక్ నొక్కండి లేదా “Hey Svara” అనండి.',hi:'कुछ सुनाई नहीं दिया, इसलिए सुनना बंद कर दिया. ज़रूरत हो तो माइक दबाएँ या “Hey Svara” कहें.'},
 stoppedShort:{en:'Okay, I’ll stop here. Thanks!',te:'సరే, ఇక్కడ ఆపుతున్నాను. ధన్యవాదాలు!',hi:'ठीक है, यहीं रुकती हूँ. धन्यवाद!'},
};
/** Said when the words were not clear enough to act on. */
const UNCLEAR:Record<Lang,string>={en:'Sorry, I didn’t catch that clearly. Please say it again.',te:'క్షమించండి, సరిగ్గా వినపడలేదు. మళ్లీ చెప్పండి.',hi:'माफ़ कीजिए, साफ़ सुनाई नहीं दिया. कृपया दोबारा कहें.'};
/** One or two words that aren't a command or a question: ask, never guess (e.g. "hello hello" is not the song "Hello"). */
const CLARIFY:Record<Lang,string>={en:'What would you like to know about “{topic}”? You can say “tell me about {topic}”, or just say “yes”.',te:'“{topic}” గురించి ఏమి తెలుసుకోవాలి? “{topic} గురించి చెప్పు” అనండి, లేదా “అవును” అనండి.',hi:'“{topic}” के बारे में क्या जानना है? “{topic} के बारे में बताओ” कहें, या बस “हाँ” कहें.'};
/** Nothing found: a plain, polite "sorry" about what was asked — never which sites were searched. */
const NOT_FOUND:Record<Lang,string>={en:'Sorry, I can’t answer that about “{topic}” right now. Try asking it another way.',te:'క్షమించండి, “{topic}” గురించి ఇప్పుడు సమాధానం చెప్పలేను. వేరే విధంగా అడిగి చూడండి.',hi:'माफ़ कीजिए, “{topic}” के बारे में अभी जवाब नहीं दे सकती. दूसरे तरीके से पूछकर देखें.'};
const PUBLIC_INTENTS=new Set(['time','date','wake','offline-help','battery-help','cancel']);
const NativeActions=svaraAndroid<{openAlarmSetup(input:{hour:number;minute:number;label:string}):Promise<{opened:boolean;requiresConfirmation:boolean}>;scheduleCalendarReminder(input:{atEpochMillis:number;label:string}):Promise<{scheduled:boolean;id:number;exact:boolean;mayBeDelayed:boolean;rebootRestoreAttempted:boolean}>;listCalendarReminders():Promise<{items:Array<{id:number;atEpochMillis:number;label:string}>}>;cancelCalendarReminder(input:{id:number}):Promise<{cancelled:boolean}>;openContactsPicker():Promise<{name:string;number:string;numberReturned:boolean;callPlaced:boolean}>;composeSms(input:{number:string;message:string}):Promise<{opened:boolean;sent:boolean;callEnded:boolean}>;getCallControlStatus():Promise<{isDefaultDialer:boolean;incomingCallControlAvailable:boolean}>;rejectIncomingCall():Promise<{rejected:boolean;callerNumber:string}>;answerIncomingCall():Promise<{answered:boolean}>;openDefaultDialerSettings():Promise<{opened:boolean;changedRole:boolean}>;
 dismissAlarm(input:{snooze?:boolean;mode?:'next'}):Promise<{handled:boolean;reason?:string}>;placeCall(input:{number:string}):Promise<{placed:boolean;dialerOpened:boolean}>;
 endCall():Promise<{ended:boolean;reason?:string}>;findContacts(input:{query:string}):Promise<{permission:boolean;items:{name:string;number:string}[]}>;listContacts():Promise<{permission:boolean;items:{name:string;number:string}[]}>;
 launchAction(input:{kind:'play'|'youtube'|'navigate'|'whatsapp';query?:string;number?:string;text?:string}):Promise<{opened:boolean}>;
 closeApp(input:{name:string}):Promise<{closed:boolean;label?:string;ended?:boolean;reason?:string}>;mediaControl(input:{action:string;onlyIfPlaying?:boolean}):Promise<{sent:boolean;wasPlaying:boolean;started?:boolean}>;setVolume(input:{action:string;percent?:number}):Promise<{changed:boolean;percent?:number;muted?:boolean;reason?:string}>;
 setNotificationAnnouncements(input:{enabled:boolean}):Promise<{enabled:boolean;access:boolean}>;readNotification(input:{key:string}):Promise<{found:boolean;app?:string;title?:string;text?:string}>;notificationSummary():Promise<{access:boolean;available?:boolean;connected?:boolean;total:number;apps:{app:string;count:number;senders:string[]}[]}>;readAppNotifications(input:{app:string;limit?:number}):Promise<{access:boolean;available?:boolean;items:{app:string;title:string;text:string}[]}>;clearNotifications(input:{app?:string}):Promise<{access:boolean;available?:boolean;cleared:number}>;openApp(input:{name:string}):Promise<{opened:boolean;label?:string;reason?:'not_found'|'several'|'failed';matches?:string[]}>;
 openPermissionSettings(input:{target:string}):Promise<void>;
 openPanel(input:{panel:string}):Promise<{opened:boolean}>;setWifi(input:{enabled:boolean}):Promise<{changed:boolean;already?:boolean;panelOpened?:boolean}>;
 setBluetooth(input:{enabled:boolean}):Promise<{changed:boolean;already?:boolean;promptShown?:boolean;panelOpened?:boolean;reason?:string}>;
 setFlashlight(input:{enabled:boolean}):Promise<{changed:boolean;reason?:string}>;setBrightness(input:{action:string;percent?:number}):Promise<{changed:boolean;percent?:number;reason?:string}>;
 setDoNotDisturb(input:{enabled:boolean}):Promise<{changed:boolean;reason?:string}>;getDeviceState():Promise<{battery:number;charging:boolean;wifi:boolean;bluetooth?:boolean}>;
 addListener(event:'notification',cb:(e:{key:string;app:string;title:string})=>void):Promise<{remove:()=>Promise<void>}>}>();
type DesktopBridge={invoke(method:string,options?:object):Promise<any>};
const desktopBridge=():DesktopBridge|undefined=>(globalThis as {svaraDesktop?:DesktopBridge}).svaraDesktop;
const ANNOUNCE_KEY='svara:announce-notifications';
const OfflineSpeech=registerPlugin<{availability():Promise<{supported:boolean;onDevice:boolean}>;checkLanguage(input:{language:string}):Promise<{supported:boolean;diagnosticAvailable:boolean;downloadable?:boolean;language:string}>;openSpeechSettings():Promise<void>;requestLanguagePack(input:{language:string}):Promise<{requested:boolean;installed:boolean;language:string}>;listen(input:{language:string}):Promise<{text:string}>;listenStandalone(input:{language:string}):Promise<{text:string}>;installedStandaloneModels():Promise<Record<string,boolean>>;stop():Promise<void>}>('SvaraOfflineSpeech');
/** The longest one listen may take (10 s wait for the first word + a long request + slack). */
const LISTEN_LIMIT_MS=30000;

/** A follow-up that only asks for another language — the answer is the last question again, in that language. */
export const LANGUAGE_ONLY=/^(?:(?:ade|adi|same|answer|that)\s+)?(?:telugu ?lo|in telugu|hindi ?lo|hindi me(?:in)?|in hindi|english ?lo|in english|తెలుగులో|హిందీలో|ఇంగ్లీష్‌?లో|हिंदी में|तेलुगु में|अंग्रेज़ी में|इंग्लिश में)\s*(?:cheppu|chepu|cheppandi|chepandi|cheppava|chepava|batao|bataiye|bolo|say|say it|tell|tell me|answer|kavali|చెప్పు|చెప్పండి|బతావో|बताओ|बताइए|बोलो)?[.?!]*$/iu;

/** Telugu or Hindi letters in what was heard. */
const INDIC=/[\u0900-\u097F\u0C00-\u0C7F]/u;
@Injectable({providedIn:'root'}) export class VoiceService implements OnDestroy {
 private pref=inject(PreferencesService);private alarms=inject(AlarmsService);private core=inject(SvaraCoreService);private wake=inject(WakeService);private auth=inject(DeviceAuthService);private ui=inject(UiLanguageService);private searchKey=inject(SearchKeyService);private answers=inject(AnswerCache);private voiceFailures=0;private voiceLockedUntil=0;readonly state=signal<'idle'|'listening'|'thinking'|'speaking'>('idle');readonly transcript=signal('');readonly reply=signal('',{equal:()=>false});
 /** Most recent command, numbered so repeated identical commands stay distinct in the conversation view. */
 readonly lastCommand=signal<{id:number;text:string}>({id:0,text:''});readonly error=signal('');
 readonly offlinePackStatus=signal('Not checked'); private packCheckToken=0; private speechRequestToken=0; private awaitingPhoneNumber=false; private awaitingRejectMessageNumber=false; private pendingRejectMessage:string|null=null; private replyAfterRejectedCall=false; private selectedContact: {name:string;number:string}|null=null; private recognition:any; private supported=typeof window!=='undefined'&&!!((window as any).SpeechRecognition||(window as any).webkitSpeechRecognition);
 /** "Telugu lo matladu" / Settings: from now on Svara listens, answers and speaks in that language — and says so in it. */
 setVoiceLanguage(language:SvaraLanguage){this.stop();this.pref.language.set(language);void this.wake.languageChanged();this.offlinePackStatus.set('Not checked');
  const said=({Telugu:'సరే, ఇప్పటి నుండి తెలుగులో మాట్లాడతాను.',Hindi:'ठीक है, अब से मैं हिंदी में बात करूँगी.',English:'Okay, I’ll speak English from now on.'} as const)[language];
  this.setReply(said);this.error.set('');
  if(this.pref.speakReplies()&&this.speakingSupported)this.speak(said);
  // Play install: fetch the new language's offline voice now, so the next "Hey Svara" works straight away.
  if(Capacitor.getPlatform()==='android')void this.ensureLanguagePack(VOICE_CODE[language]??'en');}
 /** Download progress of a voice language pack (Google Play installs), shown on the main screen. */
 readonly packProgress=signal<{lang:Lang;percent:number}|null>(null);
 private packInFlight=new Map<Lang,Promise<boolean>>();
 /** True once this language's offline voice is on the phone (downloading it from Play when needed). */
 ensureLanguagePack(lang:Lang):Promise<boolean>{
  const running=this.packInFlight.get(lang);if(running)return running;
  const job=(async()=>{
   const s=await SvaraVoice.languagePack({language:lang}).catch(()=>null);
   if(!s||s.installed)return !!s?.installed;
   const name=PACK_LANG[this.voiceLang()][lang];
   this.packProgress.set({lang,percent:0});this.setReply(PACK_TEXT.downloading[this.voiceLang()].replaceAll('{lang}',name).replace('{n}','0'));
   const sub=await SvaraVoice.addListener('languagePack',e=>{if(e.language===lang&&e.status==='downloading')this.packProgress.set({lang,percent:e.percent});}).catch(()=>undefined);
   const r=await SvaraVoice.downloadLanguagePack({language:lang}).catch(()=>({status:'failed' as const}));
   void sub?.remove().catch(()=>undefined);this.packProgress.set(null);
   if(r.status==='completed'){this.setReply(PACK_TEXT.ready[this.voiceLang()].replaceAll('{lang}',name));return true;}
   const key=r.status==='waiting_for_wifi'||r.status==='requires_confirmation'?'wifi':r.status==='unavailable'?'notInApk':'failed';
   this.error.set(PACK_TEXT[key][this.voiceLang()].replace('{lang}',name));
   return false;
  })().finally(()=>this.packInFlight.delete(lang));
  this.packInFlight.set(lang,job);return job;
 }
 get available(){return this.supported||DESKTOP;}get speakingSupported(){return Capacitor.getPlatform()==='android'||(typeof window!=='undefined'&&'speechSynthesis' in window);}
 start(){this.error.set('');if(Capacitor.getPlatform()==='android'){void this.startNativeOffline();return;}if(DESKTOP){void this.startDesktop();return;}if(!this.supported){this.error.set('Speech recognition is unavailable in this browser. Try Chrome on Android or type a command.');return;}
 void this.startWeb();}
 /** Browser: the tab's "Hey Svara" microphone is released while the browser's speech recognition listens, then resumed. */
 private async startWeb(){
 {const c=this.conversation;this.stop();this.conversation=c;}await this.wake.pauseWeb().catch(()=>undefined);const Ctor=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;const r=new Ctor();this.recognition=r;r.lang=SPEECH_LOCALES[this.pref.language() as SvaraLanguage];r.interimResults=true;
 // Keep listening through pauses: slow or careful speech is one request, finished after 1.8 s of quiet (20 s at most).
 r.continuous=true;r.maxAlternatives=3;
 let done=false,silence:ReturnType<typeof setTimeout>|undefined;const cap=setTimeout(()=>finish(),20_000);
 let heard:{text:string;alternatives:{language:string;text:string}[]}={text:'',alternatives:[]};
 const finish=()=>{if(done)return;done=true;clearTimeout(silence);clearTimeout(cap);try{r.stop();}catch{}const text=this.pickHeard(heard);if(text){this.transcript.set(text);this.handle(text);}};
 r.onresult=(event:any)=>{const res=Array.from(event.results as any) as any[];
  heard={text:res.map(v=>v[0].transcript).join(' ').replace(/\s+/g,' ').trim(),alternatives:[1,2].map(i=>({language:'',text:res.map(v=>(v[i]??v[0]).transcript).join(' ').replace(/\s+/g,' ').trim()}))};
  this.transcript.set(heard.text);clearTimeout(silence);silence=setTimeout(finish,1800);};
 r.onerror=(e:any)=>{
    if(this.recognition!==r)return;   // an older, replaced listen: its late events must not stop this one
    // "aborted": Svara (or the browser) stopped listening on purpose — never an error to show.
    if(e.error!=='aborted'){const m=WEB_MIC_TEXT[this.voiceLang()];this.error.set(typeof isSecureContext!=='undefined'&&!isSecureContext?this.ui.ui().wakeInsecure:e.error==='not-allowed'||e.error==='service-not-allowed'?m.denied:e.error==='network'?m.network:e.error==='no-speech'?m.noSpeech:e.error==='audio-capture'?m.noMic:m.other);}
    this.state.set('idle');};r.onend=()=>{clearTimeout(silence);clearTimeout(cap);if(this.recognition!==r)return;if(!done&&heard.text)finish();done=true;if(this.state()==='listening')this.state.set('idle');this.wake.resumeWeb();};try{r.start();this.state.set('listening');}catch{this.error.set('Unable to start microphone. Check permissions.');this.state.set('idle');this.wake.resumeWeb();}}
 /** Windows desktop app: the same offline engine and Voice ID as Android (no browser speech service). */
 /**
  * One request with Svara's own listener — the same on the Android phone and on Windows: the phone's recogniser after
  * "Hey Svara", never stuck on "Listening…", says so when nothing was heard, asks again once when unclear. Throws
  * the listener's error (no microphone, missing language pack) for the caller to handle.
  */
 private async svaraListen(token:number){
  const userKey=await this.core.userKey();
  const enrolled=await SvaraVoice.isEnrolled({userKey}).then(r=>r.enrolled).catch(()=>false);
  if(token!==this.speechRequestToken)return;
  this.state.set('listening');this.transcript.set('');
  const partial=await SvaraVoice.addListener('partial',e=>{if(token===this.speechRequestToken)this.transcript.set(e.text);}).catch(()=>undefined);
  // Voice ID needs Svara's own audio; without "Only my voice" the phone's on-device engine (best in noise) may listen.
  // After "Hey Svara" people take a breath first: wait longer for the first word.
  const afterAnswer=this.afterAnswer;this.afterAnswer=false;
  // Never stuck "listening" (a recogniser that never answers would make every later "Hey Svara" go unanswered).
  // After "Hey Svara" (Voice ID already checked on the phrase by the phone): the phone's recogniser hears the request —
  // far better than the small offline models for "open Poweramp", "notifications unnaya".
  const wakeTurn=this.wakeTurn;
  const listening=SvaraVoice.listen({language:VOICE_CODE[this.pref.language() as SvaraLanguage]??'en',userKey,verifySpeaker:enrolled&&this.pref.ownerVoiceOnly()&&!wakeTurn,phoneEngine:true,waitSeconds:10,alsoLanguages:this.others()});
  let limit:ReturnType<typeof setTimeout>|undefined;
  const result=await Promise.race([listening,new Promise<any>(r=>{limit=setTimeout(()=>{if(token===this.speechRequestToken)void SvaraVoice.stop().catch(()=>undefined);r({text:'',cancelled:true});},LISTEN_LIMIT_MS);})]).finally(()=>{clearTimeout(limit);void partial?.remove().catch(()=>undefined);});
  if(token!==this.speechRequestToken)return;
  const heard=result.cancelled?'':this.pickHeard(result);
  const how=[result.engine==='ondevice'?'phone engine':'Svara engine',result.route&&result.route!=='phone'?result.route+' mic':'',typeof result.confidence==='number'&&result.engine!=='ondevice'?'clarity '+result.confidence.toFixed(2):''].filter(Boolean).join(', ');
  // Silence after an answer ends the conversation quietly.
  if(!heard){this.log(result.cancelled?'Stopped':'Nothing heard ('+how+')');this.conversation=false;this.state.set('idle');
   // 10 s of silence: say so (a short goodbye after an answer), instead of going quiet without a word.
   if(!result.cancelled&&token===this.speechRequestToken)void this.sayStopped(afterAnswer);
   return;}
  // Not clear enough (traffic, wind): ask once to say it again rather than act on a guess.
  if(result.engine!=='ondevice'&&typeof result.confidence==='number'&&result.confidence>0&&result.confidence<VoiceService.UNCLEAR_BELOW&&this.reprompts<1&&!/^\s*\S+\s*$/.test(heard)){
   this.reprompts++;this.log('Not clear: “'+heard+'” ('+how+') — asked again');
   const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';
   this.setReply(UNCLEAR[lang]);await SvaraVoice.speak({text:UNCLEAR[lang],language:lang,rate:this.rate()}).catch(()=>undefined);
   if(token===this.speechRequestToken){this.state.set('idle');this.start();}
   return;}
  this.reprompts=0;this.speakerName.set(result.person||null);this.log('Heard “'+heard+'” ('+how+(result.person?', '+result.person:'')+')');
  this.transcript.set(heard);this.handleSpoken(heard,result.speaker);
 }
 async startDesktop(){
  const token=++this.speechRequestToken;
  try{
   await this.svaraListen(token);
  }catch(e){
   if(token!==this.speechRequestToken)return;
   const code=(e as {code?:string}).code;
   this.error.set(code==='MICROPHONE_DENIED'?'Microphone permission denied. Allow microphone access for Svara in Windows privacy settings.':code==='LANGUAGE_MODEL_MISSING'?'The offline voice pack for this language is missing. Reinstall Svara.':'Unable to start the microphone. Check that one is connected and allowed.');
   this.state.set('idle');
  }
 }
 /** A request heard by "Hey Svara" with the app closed that only the app can do ("call Amma"): do it now, as spoken. */
 doRequest(text:string){if(!text.trim())return;this.stop();this.conversation=true;this.voiceTurn=true;this.popup.set(true);this.handle(this.pickHeard({text}));}
 /** Telugu / Hindi letters → English letters, known app names first ("యూట్యూబ్" → "youtube"). */
 latin(text:string){const rz=this.rz;if(!rz)return text;let t=text;for(const [k,v] of Object.entries(APP_ALIASES).filter(([k])=>INDIC.test(k)).sort((a,b)=>b[0].length-a[0].length))t=t.split(k).join(v);return rz.romanize(t);}
 /** Telugu / Hindi letters → English letters: loaded right after start, outside the first screen's code. */
 private rz?:typeof import('./romanize');
 /** "Hey Svara" heard: answer "Yes?" by voice, then listen (like Siri / Google). */
 async answerWake(person?:string,background=false){
  if(this.state()==='listening')return;
  // Not on screen: the card is drawn over other apps by Android (mirrored from this popup, see constructor).
  this.background.set(background&&Capacitor.getPlatform()==='android');
  const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';
  // A known voice is greeted by name ("Yes, Ananth?").
  if(person)this.speakerName.set(person);
  const ackText=person?PEOPLE_TEXT.wake[lang].split('{name}').join(person):LISTENING.prompt[lang];
  this.stop();const turn=this.speechRequestToken;this.conversation=true;this.wakeTurn=true;this.log('“Hey Svara” — answering'+(person?' '+person:''));this.transcript.set('');this.setReply(ackText);
  // Small card on top of the current screen (WakePopupComponent), not a jump to Home.
  this.popup.set(true);
  // At most ~2.5 s, then listen even if the device has no voice for this language.
  // No Telugu/Hindi voice installed: still answer out loud ("Yes?" in English) instead of silence, and say how to fix it.
  const ack=SvaraVoice.speak({text:ackText,language:lang,rate:this.rate()}).catch(e=>{if(this.missingVoice(e,lang))return SvaraVoice.speak({text:SYSTEM.wakeAck.en,language:'en',rate:this.rate()}).catch(()=>undefined);return undefined;});
  await Promise.race([ack,new Promise(r=>setTimeout(r,2500))]);
  // Closed (×, Back, Stop) while it said "Yes?": stay closed — never listen again by itself.
  if(turn!==this.speechRequestToken||!this.popup())return;
  this.start();
 }
 async startNativeOffline(){
  const token=++this.speechRequestToken;
  // Preferred: Svara's own listener (svara-voice) — the phone's recogniser after "Hey Svara", noise-suppressed capture
  // with Voice ID otherwise; never stuck on "Listening…".
  try{
   await this.svaraListen(token);
   return;
  }catch(e){
   if(token!==this.speechRequestToken)return;
   if((e as {code?:string}).code==='MICROPHONE_DENIED'){this.error.set('Microphone permission denied. Allow microphone access in Android settings.');this.state.set('idle');return;}
   // Google Play install: this language's offline voice is downloaded the first time it is used, then Svara listens.
   if((e as {code?:string}).code==='LANGUAGE_MODEL_MISSING'&&Capacitor.getPlatform()==='android'){this.state.set('thinking');if(await this.ensureLanguagePack(this.voiceLang())&&token===this.speechRequestToken){this.state.set('idle');void this.startNativeOffline();}else if(token===this.speechRequestToken)this.state.set('idle');return;}
   // Otherwise (e.g. language pack not installed) fall back to the existing recognisers below.
  }
  const language=SPEECH_LOCALES[this.pref.language() as SvaraLanguage];
  try {
   const installed=await OfflineSpeech.installedStandaloneModels();
   if(token!==this.speechRequestToken)return;
   // Prefer the explicitly provisioned Vosk model: never silently send audio to a cloud recognizer.
   if(installed[language]){
    this.state.set('listening');
    const result=await OfflineSpeech.listenStandalone({language});
    if(token!==this.speechRequestToken)return;
    if(result.text)this.handle(result.text);else this.state.set('idle');
    return;
   }
   const available=await OfflineSpeech.availability();
   if(token!==this.speechRequestToken)return;
   if(!available.onDevice){this.error.set('No standalone '+this.pref.language()+' model or Android on-device recognizer installed.');this.state.set('idle');return;}
   const diagnostic=await OfflineSpeech.checkLanguage({language}).catch(()=>null);
   if(token!==this.speechRequestToken)return;
   if(diagnostic?.diagnosticAvailable&&!diagnostic.supported){this.error.set('Offline '+this.pref.language()+' speech pack is not installed.');this.state.set('idle');return;}
   this.state.set('listening');
   const result=await OfflineSpeech.listen({language});
   if(token!==this.speechRequestToken)return;
   if(result.text)this.handle(result.text);else this.state.set('idle');
  }catch(e){
   if(token!==this.speechRequestToken)return;
   const code=String(e);
   this.error.set(code.includes('MICROPHONE_PERMISSION_DENIED')?'Microphone permission denied.':code.includes('NO_SPEECH')?'No speech detected.':code.includes('RECOGNITION_TIMEOUT')?'Offline speech timed out.':code.includes('CANCELLED')?'Listening stopped.':'Offline speech failed: '+code);
   this.state.set('idle');
  }
 }
 async checkAllOfflinePacks(){
  const token=++this.packCheckToken;
  if(Capacitor.getPlatform()!=='android'){this.offlinePackStatus.set('Pack checks require the Android app.');return;}
  this.offlinePackStatus.set('Checking installed offline language packs…');
  const standalone=await OfflineSpeech.installedStandaloneModels().catch(()=>({} as Record<string,boolean>));
  if(token!==this.packCheckToken)return;
  const languages=[['Telugu','te-IN'],['Hindi','hi-IN'],['English','en-IN']] as const;
  const statuses:string[]=[];
  for(const [name,language] of languages){
   try{
    const result=await OfflineSpeech.checkLanguage({language});
    if(token!==this.packCheckToken)return;
    statuses.push(name+': '+(standalone[language]?'Vosk standalone installed':!result.diagnosticAvailable?'status unavailable':result.supported?'Android on-device installed':result.downloadable?'download available':'not installed / unsupported'));
   }catch{if(token!==this.packCheckToken)return;statuses.push(name+': check failed');}
  }
  this.offlinePackStatus.set(statuses.join(' · '));
 }
 async requestOfflineLanguagePack(){
  if(Capacitor.getPlatform()!=='android'){this.error.set('Offline language downloads are only supported in the Android app.');return;}
  const language=SPEECH_LOCALES[this.pref.language() as SvaraLanguage];
  try {const r=await OfflineSpeech.requestLanguagePack({language});
   if(r.requested)this.setReply('Requested the '+this.pref.language()+' offline speech pack from Android. Installation is not confirmed; it may require Wi-Fi, confirmation or Android speech settings. Check availability again after installing.');
  }catch{this.error.set('Android could not request this offline language pack. Open voice input settings and install it manually.');}
 }
 async requestAllOfflineLanguagePacks(){
  if(Capacitor.getPlatform()!=='android'){this.error.set('Offline language packs require Android.');return;}
  const token=++this.packCheckToken;
  const langs=[['Telugu','te-IN'],['Hindi','hi-IN'],['English','en-IN']] as const;
  const results:string[]=[];
  for(const [name,language] of langs){
   if(token!==this.packCheckToken)return;
   try{
    const status=await OfflineSpeech.checkLanguage({language});
    if(token!==this.packCheckToken)return;
    if(status.diagnosticAvailable&&status.supported){results.push(name+': installed');continue;}
    if(!status.diagnosticAvailable){results.push(name+': on-device engine unavailable');continue;}
    if(!status.downloadable){results.push(name+': model unavailable on this device');continue;}
    const request=await OfflineSpeech.requestLanguagePack({language});
    if(token!==this.packCheckToken)return;
    results.push(name+': '+(request.requested?'download requested (not yet installed)':'request failed'));
   }catch{if(token!==this.packCheckToken)return;results.push(name+': request failed');}
   this.offlinePackStatus.set(results.join(' · '));
  }
  this.offlinePackStatus.set(results.join(' · ')+' · Recheck after downloads finish.');
 }
 openOfflineSpeechSettings(){if(Capacitor.getPlatform()!=='android'){this.error.set('Android voice settings are only available in the Android app.');return;}void OfflineSpeech.openSpeechSettings().catch(()=>this.error.set('Android voice settings could not be opened.'));}
 /** Spoken commands: once Voice ID is set up, only the owner's voice runs anything beyond time/date/help. */
 /**
  * A spoken name → one contact. Tries the name as heard, in Latin letters (అమ్మ → amma) and what relations are saved as
  * (amma → Mom/Mummy), then a sound-alike match over the phone book (శ్రీను → "Srinu", Laxmi → "Lakshmi").
  */
 private async resolveContact(name:string):Promise<{permission?:boolean;pick?:{name:string;number:string};several:string[]}>{
  const queries=contactQueries(name);const seen=new Map<string,{name:string;number:string}>();
  for(const q of queries){
   const f=await NativeActions.findContacts({query:q}).catch(()=>null);
   if(f&&!f.permission)return{permission:false,several:[]};
   f?.items.forEach(c=>seen.set(c.name.toLowerCase(),c));
   const exact=f?.items.filter(c=>c.name.toLowerCase()===q.toLowerCase())??[];
   if(exact.length===1)return{pick:exact[0],several:[]};
  }
  let cands=[...seen.values()].map(c=>({c,s:Math.max(...queries.map(q=>nameMatch(q,c.name)))}));
  if(!cands.some(x=>x.s>=0.8)){
   const all=await NativeActions.listContacts().catch(()=>null);
   if(all&&!all.permission)return{permission:false,several:[]};
   cands=(all?.items??[]).map(c=>({c,s:Math.max(...queries.map(q=>nameMatch(q,c.name)))}));
  }
  cands=cands.filter(x=>x.s>=0.75).sort((a,b)=>b.s-a.s);
  if(!cands.length)return{several:[]};
  // One clear best (or the only one): that's it. Close runners-up: ask which.
  if(cands.length===1||cands[0].s-cands[1].s>=0.1)return{pick:cands[0].c,several:[]};
  return{several:cands.slice(0,4).map(x=>x.c.name)};
 }
 handleSpoken(text:string,speaker?:SpeakerResult){
  // "Hey Svara" again (in a conversation, or heard as the request): "Yes?" and listening — never sent as a question.
  if(VoiceService.WAKE_ONLY.test(text.trim().toLowerCase().replace(/[.,!?।]+/gu,'').trim())||VoiceService.WAKE_ONLY.test(this.latin(text.trim().toLowerCase()))){this.state.set('idle');void this.answerWake(undefined,this.background());return;}
  // "Don't listen" / "vinaku" / "मत सुनो": stop now and stay quiet until "Hey Svara" is said again.
  if(VoiceService.QUIET.test(text.trim().replace(/[.!?।,]+$/u,''))){this.goQuiet();return;}
  // "Yes"/"no" to Svara's own question is too short for Voice ID; only a voice that clearly isn't the owner is refused.
  if(this.pendingConfirm&&yesNo(normalize(text))){if(this.pref.ownerVoiceOnly()&&speaker?.checked&&!speaker.matched){this.refuse(text,'notRecognised');return;}this.voiceTurn=true;this.handle(text);return;}
  const offline=parseOfflineIntent(text).type;
  // Small talk and calculations (SDK public skills) are fine for anyone nearby; everything else needs the owner's voice.
  const publicCommand=PUBLIC_INTENTS.has(offline)||(offline==='unknown'&&this.core.assistant.accessOf(text)==='public');
  const ownerOnly=this.pref.ownerVoiceOnly();
  // "Only my voice" on: a voice Voice ID clearly rejects gets nothing, not even small talk.
  if(publicCommand&&ownerOnly&&speaker?.checked&&!speaker.matched){this.refuse(text,'notRecognised');return;}
  // "Only my voice" off: anyone may ask; Voice ID still isn't required.
  if(!publicCommand&&speaker&&ownerOnly){
   if(this.voiceLockedUntil>Date.now()){void this.confirmOwner(text,'locked');return;}
   if(speaker.checked&&!speaker.matched){
    if(++this.voiceFailures>=5){this.voiceFailures=0;this.voiceLockedUntil=Date.now()+60_000;void this.confirmOwner(text,'locked');return;}
    void this.confirmOwner(text,'notRecognised');return;}
   if(!speaker.checked&&(speaker.reason==='too_short'||speaker.reason==='too_quiet')){void this.confirmOwner(text,'sayAgainLonger');return;}
   if(speaker.checked&&speaker.matched)this.voiceFailures=0;
  }
  this.voiceTurn=true;this.handle(text);
 }
 /** Voice ID couldn't decide: fingerprint / screen lock (Android) or the Svara PIN confirms the owner, then the command runs. */
 private async confirmOwner(text:string,key:'notRecognised'|'locked'|'sayAgainLonger'){
  if(await this.auth.available()){
   this.state.set('thinking');
   if(await this.auth.authenticate()){this.voiceFailures=0;this.voiceLockedUntil=0;this.voiceTurn=true;this.handle(text);return;}
   this.refuse(text,key);return;
  }
  if(key==='notRecognised'){this.lastCommand.update(c=>({id:c.id+1,text}));const msg=this.ui.ui().pinNeeded;this.setReply(msg);this.state.set('idle');if(this.pref.speakReplies())this.speak(msg);return;}
  this.refuse(text,key);
 }
 private refuse(text:string,key:'notRecognised'|'locked'|'sayAgainLonger'){
  const msg=SYSTEM[key][VOICE_CODE[this.pref.language() as SvaraLanguage]??'en'];
  this.lastCommand.update(c=>({id:c.id+1,text}));this.setReply(msg);this.state.set('idle');if(this.pref.speakReplies())this.speak(msg);
 }
 stop(){this.speechRequestToken++;this.conversation=false;this.followUp=false;this.wakeTurn=false;if(Capacitor.getPlatform()==='android'){void OfflineSpeech.stop().catch(()=>{});void SvaraVoice.stop().catch(()=>{});}else if(DESKTOP)void SvaraVoice.stop().catch(()=>{});try{this.recognition?.abort();}catch{}this.recognition=undefined;if(typeof window!=='undefined'&&'speechSynthesis' in window)window.speechSynthesis.cancel();this.state.set('idle');}
 handle(input:string){const voiceTurn=this.voiceTurn;this.voiceTurn=false;let command=input.trim();if(!command)return;this.lastCommand.update(c=>({id:c.id+1,text:command}));
 // A yes/no question is open (call, end call, close app, read notification): answer it first.
 const pending=this.pendingConfirm;
 if(pending){this.pendingConfirm=null;
  if(Date.now()<pending.expires){
   // "No, clear" / "vaddu, clear cheyi" / "नहीं, हटाओ": no to the question, then the rest is the next request
   // (which follows the same subject: "clear" after "any notifications?" clears them).
   const both=command.trim().match(/^(no|nope|no thanks|vaddu|vadhu|ledu|nahi|nahin|వద్దు|లేదు|नहीं)[,.!\s]+(.+)$/iu);
   if(both&&yesNo(normalize(both[1]))==='no'){command=both[2].trim();}
   else{const yn=yesNo(normalize(command));
   if(yn==='yes'){this.transcript.set(command);this.state.set('thinking');void pending.run().then(r=>this.deliverDevice(command,r,pending.lang,voiceTurn)).catch(()=>this.deliverDevice(command,dc('failed',pending.lang),pending.lang,voiceTurn));return;}
   if(yn==='no'){this.transcript.set(command);this.deliver(command,pending.no??dc('wontDo',pending.lang),command.toLowerCase());return;}}}}
 const asked=this.pendingTopic;this.pendingTopic=null;
 if(asked&&Date.now()<asked.expires&&(yesNo(normalize(command))==='yes'||/^(?:tell me|tell me more|go on|explain|cheppu|cheppandi|chepu|batao|bataiye|చెప్పు|చెప్పండి|बताओ|बताइए)$/iu.test(command.trim().replace(/[.!?।]+$/u,''))))command='tell me about '+asked.topic;
 // Sexual/nude content is never searched or answered; where answers come from is never told (even when asked).
 if(selfHarm(command)){this.transcript.set(command);this.awaitingPhoneNumber=false;this.deliver(command,CRISIS_HELP[this.lang(command)],command.toLowerCase(),true);return;}
 // A song to play or a film asked about is a song / film ("Chori Chori", "Bomb Diggy", "Sexy Lady"): only plainly
 // pornographic words refuse it (PORN, checked inside songRequest / mediaTopic).
 if((isExplicit(command)||isCrime(command))&&!songRequest(command,parseDeviceCommand(command)?.type)&&!mediaTopic(command)){this.transcript.set(command);this.awaitingPhoneNumber=false;this.deliver(command,REFUSE_EXPLICIT[this.lang(command)],command.toLowerCase(),true);return;}
 if(asksForSource(command)||asksInternals(command)){this.transcript.set(command);this.deliver(command,NO_SOURCE[this.lang(command)],command.toLowerCase(),true);return;}
 // "Telugu lo cheppu" right after an answer: that answer again in Telugu (a follow-up), not a change of app language.
 const answerAgain=!!this.lastAsk&&Date.now()-this.lastAsk.at<120000&&/\b(?:lo|mein|me)\s+(?:cheppu|chepu|cheppandi|chepandi|reply|answer|batao|bataiye)\b|\bin\s+(?:telugu|hindi|english)\b|తెలుగులో\s*చెప్పు|हिंदी में बताओ/iu.test(command);
 const requestedLanguage=answerAgain?null:parseLanguageSwitch(command);if(requestedLanguage){this.awaitingPhoneNumber=false;this.transcript.set(command);this.setVoiceLanguage(requestedLanguage);return;}
 if(this.awaitingRejectMessageNumber){
   const raw=command.replace(/[\s()-]/g,'');
   if(/^(cancel|stop|no|never mind|వద్దు|రద్దు|रद्द करो)$/i.test(command)){
     this.awaitingRejectMessageNumber=false;this.pendingRejectMessage=null;this.replyAfterRejectedCall=false;command='Cancelled';
   }else if(/^\+?\d{7,15}$/.test(raw)){
     command=(this.replyAfterRejectedCall?'compose message ':'call cut and message ')+raw+(this.pendingRejectMessage?' saying '+this.pendingRejectMessage:'');
     this.awaitingRejectMessageNumber=false;this.pendingRejectMessage=null;this.replyAfterRejectedCall=false;
   }else if(/^(?:selected contact|the selected contact|ఎంచుకున్న కాంటాక్ట్|चुना हुआ संपर्क)$/i.test(command) && this.selectedContact){
     command=(this.replyAfterRejectedCall?'compose message ':'call cut and message ')+this.selectedContact.number+(this.pendingRejectMessage?' saying '+this.pendingRejectMessage:'');
     this.awaitingRejectMessageNumber=false;this.pendingRejectMessage=null;this.replyAfterRejectedCall=false;
   }else{
     this.error.set('Enter a valid phone number, say selected contact, or cancel. No call was ended or message sent.');
     return;
   }
 }
 const answeringWhom=this.awaitingPhoneNumber;
 if(this.awaitingPhoneNumber){this.awaitingPhoneNumber=false;const raw=command.replace(/[\s()-]/g,'');if(/^\+?\d{7,15}$/.test(raw))command='call '+raw;else if(/^(cancel|stop|no|no thanks|nothing|never mind|ledu|vaddu|nahi|వద్దు|లేదు|రద్దు|रद्द करो|नहीं)$/i.test(command.trim().replace(/[.!?।]+$/u,'')))command='Cancelled';
  // Only a name is a callee ("Amma", "Ravi office"). Anything else — "iPhone 70 mobile kavali", a question, another
  // command — is a new request, handled normally.
  else if(looksLikeName(command))command='call '+command;}
 this.transcript.set(command);this.state.set('thinking');const q=command.toLowerCase();const intent=parseOfflineIntent(command);let answer='';
 // "Hey Svara, this is Ananth": learn this voice. "Who am I?": say whose voice this sounds like.
 const intro=introName(command);
 if(intro){void this.learnPerson(intro,command);return;}
 if(asksWhoIAm(command)){const lang=this.lang(command);const who=this.speakerName();this.deliver(command,who?PEOPLE_TEXT.youAre[lang].split('{name}').join(who):PEOPLE_TEXT.unknown[lang],q);return;}
 // "Any notifications?" … "clear": a bare follow-up means the thing just asked about (within 2 minutes).
 const recent=this.lastDevice&&Date.now()-this.lastDevice.at<120000?this.lastDevice.d:null;
 const device=intent.type==='cancel'?null:(followUpCommand(command,recent)??parseDeviceCommand(command));
 if(device&&this.handlesDevice(device)){void this.runDevice(device,command,voiceTurn);return;}
 // "Stop" while music or a video plays: pause it (that is what a person means); otherwise it cancels.
 if(intent.type==='cancel'&&Capacitor.getPlatform()==='android'&&/^(?:stop|stop it|stop the song)$/i.test(q.trim().replace(/[.!?।]+$/u,''))&&!this.awaitingPhoneNumber){
  const lang=this.lang(command);void NativeActions.mediaControl({action:'pause',onlyIfPlaying:true}).catch(()=>null).then(r=>{if(r?.sent){this.lastDevice={d:{type:'media',action:'pause'},at:Date.now()};this.deliverDevice(command,dc('paused',lang),lang,voiceTurn);}else this.deliver(command,SYSTEM.cancelled[lang],q);});return;}
 if(command==='Cancelled')answer='Call request cancelled. No dialer was opened.';
 else if(intent.type==='cancel'){this.selectedContact=null;this.awaitingPhoneNumber=false;this.awaitingRejectMessageNumber=false;this.pendingRejectMessage=null;this.replyAfterRejectedCall=false;answer=SYSTEM.cancelled[this.lang(command)];}
 else if(/(?:what can you do|your capabilities|what are your features|నువ్వు ఏమి చేయగలవు|నువ్వు ఏం చేయగలవు|तुम क्या कर सकते हो)/i.test(q)){void this.answerDisclosure('cap',command,q);return;}
 else if(/(?:privacy policy|privacy rules|గోప్యతా విధానం|गोपनीयता नीति)/i.test(q)){void this.answerDisclosure('privacy',command,q);return;}
 else if(/(?:terms and conditions|terms of use|t&c|నిబంధనలు|नियम और शर्तें)/i.test(q)){void this.answerDisclosure('terms',command,q);return;}
 else if(/(?:faq|frequently asked questions|common questions|సాధారణ ప్రశ్నలు)/i.test(q)){void this.answerDisclosure('faq',command,q);return;}
 else if(/^(?:(?:hey|hi)\s+)?svara[,\s]+(?:choose|pick|select)\s+(?:a\s+)?contact$|^(?:choose|pick|select)\s+(?:a\s+)?contact$/i.test(command)){
   if(Capacitor.getPlatform()!=='android')answer='The Android system contacts picker is not available in this browser. Enter a phone number to open the dialer.';
   else {
     answer='Opening the Android contacts picker. Choose a contact; Svara will show the number and will not place a call.';
     void NativeActions.openContactsPicker().then(c=>{
       const number=c.number.replace(/[\s().-]/g,'');if(!/^\+?\d{7,15}$/.test(number)){this.selectedContact=null;this.error.set('Selected contact has no valid dialable phone number.');return;}this.selectedContact={name:c.name,number};this.setReply('Selected '+c.name+': '+number+'. No call was placed. Say call selected contact to open the dialer.');
     }).catch(e=>this.error.set(String(e).includes('CONTACT_SELECTION_CANCELLED')?'Contact selection cancelled. No call was placed.':'Could not read the selected contact. No call was placed.'));
   }
 }
 else if(/^(?:(?:(?:hey|hi)\s+)?svara[,\s]+)?call\s+(?:the\s+)?selected\s+contact$/i.test(command)){
   if(!this.selectedContact)answer='No contact selected. Say choose contact first.';
   else {const selected=this.selectedContact;this.selectedContact=null;answer='Opening dialer for '+selected.name+'. Confirm the call yourself.';if(typeof window!=='undefined')window.location.href='tel:'+encodeURIComponent(selected.number);}
 }
 else if(/^(?:(?:(?:hey|hi)\s+)?svara[,\s]+)?(?:answer|accept|pick up)\s+(?:the\s+)?(?:incoming\s+)?call$/i.test(command)){
   answer='Checking Android incoming call. This requires Svara to be your chosen default phone app.';
   if(Capacitor.getPlatform()==='android')void NativeActions.answerIncomingCall().then(r=>this.setReply(r.answered?'Incoming call answered.':'No ringing call was available.')).catch(()=>this.error.set('Cannot answer: choose Svara as the default dialer in Android settings first.'));
   else answer='Incoming call control is only available on Android.';
 }
 else if(/^(?:(?:(?:hey|hi)\s+)?svara[,\s]+)?(?:reject|decline|cut|end)\s+(?:the\s+)?(?:incoming\s+)?call$/i.test(command)){
   answer='Checking Android incoming call. This requires Svara to be your chosen default phone app.';
   if(Capacitor.getPlatform()==='android')void NativeActions.rejectIncomingCall().then(r=>this.setReply(r.rejected?'Incoming call rejected.':'No ringing call was available.')).catch(()=>this.error.set('Cannot reject: choose Svara as the default dialer in Android settings first.'));
   else answer='Incoming call control is only available on Android.';
 }
 else if(/^(?:(?:(?:hey|hi)\s+)?svara[,\s]+)?(?:enable|set up|setup|configure)\s+(?:incoming\s+)?call\s+control$/i.test(command)){
   answer='Opening Android default phone app selection. Changing the default dialer requires your consent.';
   if(Capacitor.getPlatform()==='android')void NativeActions.openDefaultDialerSettings().catch(()=>this.error.set('Unable to open default phone app selection.'));
   else answer='Default phone app selection is only available on Android.';
 }
 else if(/^compose message \+?[0-9]{7,15}(?: saying .*)?$/i.test(command)){
   const match=command.match(/^compose message (\+?[0-9]{7,15})(?: saying (.*))?$/i)!;
   answer='Opening SMS draft. Review the recipient and press Send yourself.';
   if(Capacitor.getPlatform()==='android')void NativeActions.composeSms({number:match[1],message:match[2]||'I cannot take your call right now. I will get back to you soon.'}).catch(()=>this.error.set('SMS composer unavailable. No message was sent.'));
   else answer='SMS composer is only available in the Android app.';
 }
 else if(intent.type==='reject-and-message'){
   const number=intent.number||null;
   if(Capacitor.getPlatform()!=='android'){answer='Call rejection and SMS composer are Android-only. No message was sent.';}
   else {
     answer='Checking for a ringing call. No SMS will be sent automatically.';
     void NativeActions.rejectIncomingCall().then(r=>{
       if(!r.rejected){this.setReply('No incoming call was rejected. No SMS draft opened.');return;}
       const recipient=number||r.callerNumber;
       if(!recipient){
         this.awaitingRejectMessageNumber=true;
         this.replyAfterRejectedCall=true;
         this.pendingRejectMessage=intent.message||null;
         this.setReply('Call rejected. Caller number unavailable. Say a phone number or selected contact to prepare the SMS draft; the call will not be rejected again.');
         return;
       }
       this.setReply('Call rejected. Opening SMS draft for '+recipient+'. Review and press Send.');
       return NativeActions.composeSms({number:recipient,message:intent.message||'I cannot take your call right now. I will get back to you soon.'});
     }).catch(()=>this.error.set('Could not reject incoming call or open SMS composer. No message was sent.'));
   }
 }
 else if(intent.type==='wake')answer=SYSTEM.listening[this.lang(command)];
 else if(intent.type==='dial'){answer='Opening the phone dialer for '+intent.number+'. Confirm the call yourself. No call has been placed by Svara.';if(typeof window!=='undefined'){try{window.location.href='tel:'+encodeURIComponent(intent.number);}catch{this.error.set('Could not open the dialer on this device. No call was placed.');}}}
 else if(intent.type==='call-clarify'){
   // Asked once already (e.g. a name in a browser tab, where contacts can't be read): don't loop.
   if(answeringWhom)answer=dc('onlyPhone',this.lang(command));
   else{this.awaitingPhoneNumber=true;this.followUp=voiceTurn;answer=dc('whichNumber',this.lang(command));}
 }
 else if(intent.type==='maps'){
   // A user-initiated command opens an external maps app/site; no location permission
   // is requested and no background location tracking is performed by Svara.
   const destination=intent.destination;
   answer='Opening maps for '+destination+'. Review the destination and start navigation yourself. Svara has not accessed your location.';
   {const cid=this.lastCommand().id,l=this.lang(command);void import('./geo').then(g=>{if(this.lastCommand().id===cid)this.extras.set({id:cid,actions:g.tripActions(null,destination,null,l),images:[]});});}
   if(typeof window!=='undefined'){
     // A new tab/app: never replace Svara's own page.
     const url='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(destination);
     try {window.open(url,'_blank','noopener,noreferrer');} catch {this.error.set('Unable to open maps on this device.');}
   }
 }
 else if(intent.type==='maps-clarify')answer='Tell me a destination, for example: directions to Hyderabad railway station.';
 else if(intent.type==='offline-help')answer='Without internet I can handle typed commands for time, date, alarms, and opening a dialer. Speech recognition may require internet on this browser. Keep Svara open for browser alarms.';
 else if(intent.type==='time'||intent.type==='date'){const l=this.lang(command);const canon={time:{en:'what is the time',te:'సమయం ఎంత',hi:'समय क्या है'},date:{en:'what is the date',te:'తేదీ ఏమిటి',hi:'आज की तारीख क्या है'}}[intent.type][l];void this.answerWithSkills(canon,this.lastCommand().id,command);return;}
 else if(intent.type==='alarm-list'&&Capacitor.getPlatform()==='android'){
   answer='Checking saved Android reminders…';
   void NativeActions.listCalendarReminders().then(r=>{
     const items=r.items||[];
     this.setReply(items.length?'Upcoming Android reminders: '+items.slice(0,5).map(a=>a.label+' at '+new Date(a.atEpochMillis).toLocaleString()).join('; ')+(items.length>5?'; and '+(items.length-5)+' more.':'.'):'No upcoming saved Android reminders.');
   }).catch(()=>this.error.set('Could not read Android reminders. No reminders were changed.'));
 }
 else if(intent.type==='alarm-cancel'&&Capacitor.getPlatform()==='android'){
   answer='Checking the next saved Android reminder…';
   void NativeActions.listCalendarReminders().then(async r=>{
     const next=(r.items||[]).filter(a=>a.atEpochMillis>Date.now()).sort((a,b)=>a.atEpochMillis-b.atEpochMillis)[0];
     if(!next){this.setReply('No upcoming saved Android reminders to cancel.');return;}
     const result=await NativeActions.cancelCalendarReminder({id:next.id});
     if(result.cancelled)this.setReply('Cancelled next Android reminder: '+next.label+' at '+new Date(next.atEpochMillis).toLocaleString()+'.');
     else this.error.set('Android did not confirm reminder cancellation.');
   }).catch(()=>this.error.set('Could not cancel Android reminder. Check the alarm in the app.'));
 }
 else if(intent.type==='alarm-list'){const upcoming=this.alarms.alarms().filter(a=>a.enabled&&Date.parse(a.at)>Date.now()).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));answer=upcoming.length?'Your next alarms: '+upcoming.slice(0,5).map(a=>a.label+' at '+new Date(a.at).toLocaleString()).join('; ')+(upcoming.length>5?'; and '+(upcoming.length-5)+' more.':'.'):'You have no upcoming alarms.';}
 else if(intent.type==='alarm-cancel'){const upcoming=this.alarms.alarms().filter(a=>a.enabled&&Date.parse(a.at)>Date.now()).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));if(upcoming.length){const first=upcoming[0];const removed=this.alarms.remove(first.id);answer=removed?'Cancelled your next alarm: '+first.label+' at '+new Date(first.at).toLocaleString()+'.':'Could not cancel the alarm because local storage is unavailable.';}else answer='You have no upcoming alarms to cancel.';}
 else if(intent.type==='alarm'){const parsed=parseAlarmCommand(intent.command.replace(/^(?:(?:(?:hey|hi)\s+)?svara[,\s]+|(?:హే\s*)?స్వరా[,\s]+|(?:हे\s*)?स्वरा[,\s]+)/i,''));if('question' in parsed)answer=parsed.question;else if(Capacitor.getPlatform()==='android'){
   const when=new Date(parsed.at);
   answer='Requesting an Android calendar reminder for '+when.toLocaleString()+'. Android may delay delivery; notification permission is needed. Reboot restoration is attempted but not guaranteed.';
   void NativeActions.scheduleCalendarReminder({atEpochMillis:when.getTime(),label:parsed.label}).then(r=>{
     if(r.scheduled)this.setReply('Android reminder #'+r.id+' scheduled for '+when.toLocaleString()+'. This is not an exact alarm; it may be delayed. Reboot restoration is attempted but not guaranteed.');
     else this.error.set('Android reminder was not scheduled.');
   }).catch(()=>this.error.set('Android reminder scheduling failed. No native reminder was created.'));
  }else{const saved=this.alarms.add(parsed.label,parsed.at);answer=saved?'Alarm saved for '+new Date(parsed.at).toLocaleString()+'. Keep Svara open: browser alarms cannot ring reliably when the app is closed.':'I could not save the alarm. Please check the date and local storage.';}}
 else if(intent.type==='battery-help')answer='Battery percentage requires a device-supported battery API or Android integration. I have not read your battery status.';
 else if(intent.type==='settings')answer='This system control requires Android integration or manual settings. I have not changed any device setting.';
 else if(/(close|force stop|kill|quit).*(app|application|whatsapp|browser)/i.test(q))answer='Browsers cannot force-close other applications. Android also restricts third-party app termination. I have not closed anything.';
 else if(/(whatsapp|reply message|answer call|end call)/i.test(q))answer='This action requires explicit Android permissions and a native integration. I have not sent a message or controlled a call.';
 if(!answer){void this.answerWithSkills(command,this.lastCommand().id);return;}
 this.deliver(command,answer,q);}
 private voiceTurn=false;
 /** This conversation began with "Hey Svara" (its Voice ID checked on the phrase): requests use the phone's recogniser. */
 private wakeTurn=false;
 /** The conversation with the answer server (last 4 questions + short answers; forgotten after 10 minutes, or on
  *  "Clear conversation") — so follow-ups continue the same subject, like ChatGPT / Gemini. */
 private chat:{q:string;a:string}[]=[];private talkAt=0;
 private get lastAsk(){return this.chat.length&&Date.now()-this.talkAt<120000?{...this.chat[this.chat.length-1],at:this.talkAt}:null;}
 forgetConversation(){this.chat=[];this.talkAt=0;}
 private pendingConfirm:{lang:Lang;run:()=>Promise<string>;no?:string;expires:number}|null=null;
 /** Svara asked "what about X?": "yes" / "tell me" answers it. */
 private pendingTopic:{topic:string;expires:number}|null=null;
 private followUp=false;
 /**
  * "Hey Svara" starts a conversation, like Siri/Google Assistant: after each spoken answer Svara listens again, until
  * the person stops talking (no speech), says they're done ("thanks", "bye", "stop") or touches the screen.
  */
 private conversation=false;
 /** Who is speaking, when their voice was recognised (people who introduced themselves). */
 readonly speakerName=signal<string|null>(null);
 /** "Hey Svara" card shown over the current screen while Svara answers a wake. */
 /** The answer being read aloud after a tap (its plain text), or null. */
 readonly reading=signal<string|null>(null);
 /** Tap an answer: read it aloud (also when "Speak replies" is off); tap the same answer while it reads: stop. */
 readAloud(text:string){
  const t=(isMarkdown(text)?plainText(text):text).trim();if(!t)return;
  const again=this.state()==='speaking'&&this.reading()===t;
  this.stop();this.reading.set(null);if(again)return;
  this.reading.set(t);this.speak(t);
 }
 /** The 🔊 / 🔇 switch on the assistant screen: "Speak replies" on or off (stops a reply being read). */
 toggleSpeaking(){const on=!this.pref.speakReplies();this.pref.speakReplies.set(on);if(!on&&this.state()==='speaking')this.stop();}
 readonly popup=signal(false);
 /** The wake was answered while the app is in the background: the popup is mirrored to Android's card over other apps. */
 readonly background=signal(false);
 /** × on the card (in the app or over other apps): stop listening and close. */
 closePopup(){this.stop();this.popup.set(false);}
 /** Below this Vosk word confidence the words were probably misheard (noise): ask once instead of guessing. */
 private static readonly UNCLEAR_BELOW=0.5;
 private reprompts=0;
 /** The last few listening events, shown under "Hey Svara" settings so a problem in a real place can be seen. */
 readonly heardLog=signal<{at:number;text:string}[]>([]);
 log(text:string){this.heardLog.update(l=>[{at:Date.now(),text},...l].slice(0,12));}
 /** Asked to stop listening: Svara answers once and goes quiet; only "Hey Svara" (or the mic) wakes it again. */
 private static readonly WAKE_ONLY=/^(?:(?:hey|hi|ok|okay)\s+)?(?:svara|swara|svaraa|swaraa)$|^(?:హే\s*)?స్వరా?$|^(?:हे\s*)?स्वरा?$/u;
 private static readonly QUIET=/^(?:(?:please|ok|okay|svara|hey svara)[, ]+)?(?:(?:don'?t|do not|dont|stop)\s+(?:the\s+)?listen(?:ing)?(?:\s+(?:now|to me))?|stop listening|stop svara|be quiet|quiet|shut up|go to sleep|sleep now|mute|enough|that'?s enough|(?:nuvvu\s+)?(?:vinaku|vinoddu|vinodhu|vinakandi|vinakunda undu)|aapu|aapey|aagu|ika aapu|inka aapu|silent|be silent|silent (?:avvu|ayyi|ga undu|aipo|ayipo|mode)|keep quiet|kaamga undu|kamga undu|not you|not talking to you|i'?m not talking to you|(?:ninnu|nee tho|neetho|ninu) (?:kaadu|kadu|kaadhu)|ninnu kaadu le|tumse nahi|tumhe nahi|chup|chup raho|mat suno|sunna band karo|band karo|ruko|సైలెంట్|సైలెంట్ అవ్వు|సైలెంట్‌గా ఉండు|నిన్ను కాదు|నీతో కాదు|ఆపు|ఆగు|వినకు|వినొద్దు|ఇక ఆపు|చాలు ఆపు|साइलेंट|तुमसे नहीं|तुम्हें नहीं|चुप|चुप रहो|मत सुनो|सुनना बंद करो|रुको|बंद करो)$/iu;
 private goQuiet(){
  const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';const msg=QUIET_TEXT[lang];
  this.stop();this.log('Quiet until “Hey Svara”');this.setReply(msg);
  const done=()=>this.popup.set(false);
  if(this.pref.speakReplies())void SvaraVoice.speak({text:msg,language:lang,rate:this.rate()}).catch(()=>undefined).finally(done);else setTimeout(done,1500);
 }
 private static readonly DONE=/^(?:ok|okay|ok then|sare|sari|సరే|ठीक है|theek hai|thanks?|thank you|thanks a lot|that'?s (?:it|all)|bye|goodbye|stop|ok bye|nothing|no|nope|no thanks|no thank you|not now|ledu|emi ledu|inka em ledu|nahi|kuch nahi|లేదు|ఏమీ లేదు|नहीं|chalu|chaalu|inka emi ledu|vaddu|dhanyavaad|dhanyavad|shukriya|bas|ధన్యవాదాలు|థాంక్స్|చాలు|ఇంకేమీ లేదు|వద్దు|बस|धन्यवाद|शुक्रिया|कुछ नहीं)$/iu;
 private lang(text:string):Lang{return detectLang(text,VOICE_CODE[this.pref.language() as SvaraLanguage]??'en');}
 /** Calls fall back to the dialer flow in a browser; everything else answers honestly where it can't run. */
 private handlesDevice(d:DeviceCommand):boolean{
  if(Capacitor.getPlatform()==='android')return true;
  return d.type!=='call-number'&&d.type!=='call-contact'&&d.type!=='call-ask';
 }
 private ask(lang:Lang,question:string,run:()=>Promise<string>,no?:string){this.pendingConfirm={lang,run,no,expires:Date.now()+30_000};return question;}
 private lastDevice:{d:DeviceCommand;at:number}|null=null;
 /** "Okay, done — anything else?": runs the device command, then (for spoken commands) listens once for the next request. */
 private async runDevice(d:DeviceCommand,command:string,voiceTurn:boolean){
  this.lastDevice={d,at:Date.now()};
  const lang=this.lang(command);let out:string;
  try{out=await this.deviceAnswer(d,lang);}catch{out=dc('failed',lang);}
  this.deliverDevice(command,out,lang,voiceTurn);
 }
 private deliverDevice(command:string,out:string,lang:Lang,voiceTurn:boolean){
  // A question back ("Whom should I call?", "Read the WhatsApp ones?") is not followed by "Anything else?".
  const asking=!!this.pendingConfirm||this.awaitingPhoneNumber;
  const text=asking?out:out+' '+dc('anythingElse',lang);
  this.followUp=voiceTurn;
  this.deliver(command,text,command.toLowerCase());
  if(!this.pref.speakReplies()||!this.speakingSupported)this.listenAgain();
 }
 /** One app's notifications, aloud: "WhatsApp. Ravi: Reaching by 6. Amma: Call me." Read live, never stored. */
 private async readAppNotifications(app:string,lang:Lang):Promise<string>{
  const r=await NativeActions.readAppNotifications({app,limit:5});
  if(r.available===false)return dc('playOnly',lang);
  if(!r.access){void NativeActions.openPermissionSettings({target:'notifications'}).catch(()=>undefined);return dc('needAccess',lang);}
  if(!r.items.length)return dc('noAppNotifications',lang,{app});
  return r.items[0].app+'. '+r.items.map(i=>[i.title,i.text].filter(Boolean).map(cleanNotice).filter(Boolean).join(': ').slice(0,240)).filter(Boolean).map(t=>/[.!?।]$/.test(t)?t:t+'.').join(' ');
 }
 /** A permission Android won't ask for again: open Svara's app settings and say exactly what to allow, or to do it by hand. */
 private permissionMissing(key:'contactsPermission'|'callPermission'|'btPermission',lang:Lang):string{void NativeActions.openPermissionSettings({target:'app'}).catch(()=>undefined);return dc(key,lang);}
 private listenAgain(){if(!this.followUp)return;this.followUp=false;const turn=this.speechRequestToken;setTimeout(()=>{if(turn===this.speechRequestToken&&this.state()==='idle'){this.afterAnswer=true;this.start();}},250);}
 /** Set by listenAgain: this listen follows an answer ("Anything else?"), so silence gets the short goodbye. */
 private afterAnswer=false;
 /** "I didn't hear anything, so I've stopped listening." — not saved to history, never followed by more listening. */
 private async sayStopped(afterAnswer:boolean){
  const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';const text=afterAnswer?LISTENING.stoppedShort[lang]:LISTENING.stopped[lang];
  this.setReply(text);
  if(this.pref.speakReplies()&&this.speakingSupported){this.state.set('speaking');await SvaraVoice.speak({text,language:lang,rate:this.rate()}).catch(()=>undefined);if(this.state()==='speaking')this.state.set('idle');}
 }
 /** Mic button / bubble: say "Yes? I'm listening." (instead of a beep), then listen. */
 async talk(){
  if(this.state()==='listening')return;
  const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';
  if(Capacitor.getPlatform()==='android'&&this.pref.speakReplies()&&this.speakingSupported){
   this.stop();const turn=this.speechRequestToken;this.setReply(LISTENING.prompt[lang]);
   await Promise.race([SvaraVoice.speak({text:LISTENING.prompt[lang],language:lang,rate:this.rate()}).catch(()=>undefined),new Promise(r=>setTimeout(r,2500))]);
   if(turn!==this.speechRequestToken)return;
  }
  this.start();
 }
 private async deviceAnswer(d:DeviceCommand,lang:Lang):Promise<string>{
  const android=Capacitor.getPlatform()==='android';const desk=desktopBridge();
  switch(d.type){
   case 'alarm-off':case 'alarm-snooze':{
    if(!android)return dc('onlyPhone',lang);
    const r=await NativeActions.dismissAlarm({snooze:d.type==='alarm-snooze'});
    return r.handled?dc(d.type==='alarm-off'?'alarmOff':'alarmSnoozed',lang):dc('noClock',lang);}
   case 'end-call':{
    if(!android)return dc('onlyPhone',lang);
    return this.ask(lang,dc('confirmEndCall',lang),async()=>{const r=await NativeActions.endCall();
     if(r.ended)return dc('callEnded',lang);
     if(r.reason==='permission_denied')return this.permissionMissing('callPermission',lang);
     return dc(r.reason==='android_too_old'?'callOld':'noCall',lang);});}
   case 'call-number':return this.ask(lang,dc('confirmCall',lang,{who:d.number.split('').join(' ')}),()=>this.placeCall(d.number,d.number,lang));
   case 'call-contact':{
    const r=await this.resolveContact(d.name);
    if(r.permission===false)return this.permissionMissing('contactsPermission',lang);
    // Several close matches: say them and listen for the full name (it is then called after a yes).
    if(!r.pick){if(r.several.length)this.awaitingPhoneNumber=true;return r.several.length?dc('whichContact',lang,{list:r.several.join(', ')}):dc('noContact',lang,{who:d.name});}
    const pick=r.pick;
    return this.ask(lang,dc('confirmCall',lang,{who:pick.name}),()=>this.placeCall(pick.number,pick.name,lang));}
   case 'play-search':case 'youtube-search':case 'navigate':{
    if(!android){const url=d.type==='navigate'?'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(d.place):'https://www.youtube.com/results?search_query='+encodeURIComponent(d.query);window.open(url,'_blank','noopener,noreferrer');}
    else{const r=await NativeActions.launchAction(d.type==='navigate'?{kind:'navigate',query:d.place}:{kind:d.type==='play-search'?'play':'youtube',query:d.query});if(!r.opened)return dc('noApp2',lang);}
    return d.type==='navigate'?dc('navigating',lang,{place:d.place}):dc(d.type==='play-search'?'playingSearch':'youtubeSearch',lang,{what:d.query});}
   case 'whatsapp-message':{
    if(!android)return dc('onlyApps',lang);
    const r=await this.resolveContact(d.name);
    if(r.permission===false)return this.permissionMissing('contactsPermission',lang);
    if(!r.pick)return r.several.length?dc('whichContact',lang,{list:r.several.join(', ')}):dc('noContact',lang,{who:d.name});
    const o=await NativeActions.launchAction({kind:'whatsapp',number:r.pick.number,text:d.text});
    return o.opened?dc('whatsappReady',lang,{who:r.pick.name}):dc('noApp2',lang);}
   case 'media':{
    if(android){const r=await NativeActions.mediaControl({action:d.action});if(d.action==='play'&&r.started===false)return dc('noMusicApp',lang);}
    else if(desk){const r=await desk.invoke('deviceControl',{action:d.action});if(!r?.done)return dc('failed',lang);}
    else return dc('onlyApps',lang);
    return dc(d.action==='pause'?'paused':d.action==='play'?'played':d.action==='next'?'next':d.action==='previous'?'previous':'stopped',lang);}
   case 'volume':case 'volume-set':{
    if(android){const r=await NativeActions.setVolume(d.type==='volume-set'?{action:'set',percent:d.percent}:{action:d.action});
     if(!r.changed)return dc(r.reason==='do_not_disturb'?'dnd':'failed',lang);
     if(d.type==='volume-set')return dc('volumeAt',lang,{n:r.percent??d.percent});
     return dc(d.action==='mute'?'muted':d.action==='unmute'?'unmuted':d.action==='up'?'volumeUp':'volumeDown',lang);}
    if(desk){if(d.type==='volume-set')return dc('failed',lang);const r=await desk.invoke('deviceControl',{action:d.action});if(!r?.done)return dc('failed',lang);
     return dc(r.toggled?'muteToggled':d.action==='up'?'volumeUp':'volumeDown',lang);}
    return dc('onlyApps',lang);}
   case 'call-ask':{
    // "Call" alone: ask whom, then listen; the answer (a name or a number) becomes "call …".
    this.awaitingPhoneNumber=true;
    return dc('whichNumber',lang);}
   case 'notifications':{
    if(!android)return dc('onlyPhone',lang);
    const r=await NativeActions.notificationSummary();
    if(r.available===false)return dc('playOnly',lang);
    if(!r.access){void NativeActions.openPermissionSettings({target:'notifications'}).catch(()=>undefined);return dc('needAccess',lang);}
    if(!r.total)return dc('noNotifications',lang);
    const parts=r.apps.slice(0,6).map(a=>a.app+' '+a.count+(a.senders.length?' ('+a.senders.slice(0,2).join(', ')+')':''));
    const more=r.apps.length>6?dc('andMoreApps',lang,{n:String(r.apps.length-6)}):'';
    const top=r.apps[0].app;
    return this.ask(lang,dc('notificationSummary',lang,{n:String(r.total),list:parts.join(', ')+more,app:top}),()=>this.readAppNotifications(top,lang),dc('silent',lang));}
   case 'notifications-clear':{
    if(!android)return dc('onlyPhone',lang);
    const r=await NativeActions.clearNotifications({app:d.app});
    if(r.available===false)return dc('playOnly',lang);
    if(!r.access){void NativeActions.openPermissionSettings({target:'notifications'}).catch(()=>undefined);return dc('needAccess',lang);}
    const from=d.app?' ('+d.app.replace(/\b\w/g,c=>c.toUpperCase())+')':'';
    return r.cleared?dc('cleared',lang,{n:String(r.cleared),from}):dc('nothingToClear',lang,{from});}
   case 'notifications-read':{
    if(!android)return dc('onlyPhone',lang);
    return this.readAppNotifications(d.app,lang);}
   case 'open-app':{
    const site=WEB_APPS[d.app];const label=d.app.replace(/\b\w/g,c=>c.toUpperCase());
    const openSite=()=>{window.open(site!,'_blank','noopener,noreferrer');};
    if(android){
     const r=await NativeActions.openApp({name:d.app});
     if(r.opened)return dc('opening',lang,{app:r.label??label});
     if(r.reason==='several')return dc('whichApp',lang,{list:(r.matches??[]).join(', ')});
     if(site){openSite();return dc('openedSite',lang,{app:label});}
     return dc('noApp',lang,{app:d.app});}
    if(desk){
     const uri=WINDOWS_URIS[d.app];
     if(uri){const r=await desk.invoke('openUri',{uri}).catch(()=>null);if(r?.opened)return dc('opening',lang,{app:label});}
     if(site){openSite();return dc('openedSite',lang,{app:label});}
     return dc('noApp',lang,{app:d.app});}
    if(site){openSite();return dc('opening',lang,{app:label});}
    return dc('webOpenOnly',lang,{app:d.app});}
   case 'close-app':{
    if(android){const name=d.app.replace(/\s+app$/,'').trim();const r=await NativeActions.closeApp({name});
     return r.closed?dc('closedApp',lang,{app:r.label??name}):dc('noApp',lang,{app:name});}
    if(!desk)return dc('onlyApps',lang);
    const name=d.app.replace(/\s+app$/,'').trim();const exe=WINDOWS_APPS[name];
    if(!exe)return dc('unknownApp',lang,{app:d.app});
    const label=name.replace(/\b\w/g,c=>c.toUpperCase());
    return this.ask(lang,dc('confirmClose',lang,{app:label}),async()=>{const r=await desk.invoke('deviceControl',{action:'close-app',exe});
     return r?.done?dc('closed',lang,{app:label}):r?.reason==='not_running'?dc('notRunning',lang,{app:label}):dc('failed',lang);});}
   case 'wifi':{
    if(android){const r=await NativeActions.setWifi({enabled:d.enabled});return r.changed?dc(d.enabled?'wifiOn':'wifiOff',lang):r.already?dc('already',lang):dc('wifiPanel',lang);}
    return this.desktopSettings('wifi',lang);}
   case 'bluetooth':{
    if(android){const r=await NativeActions.setBluetooth({enabled:d.enabled});
     if(r.reason==='no_bluetooth')return dc('noBluetooth',lang);if(r.reason==='permission_denied')return this.permissionMissing('btPermission',lang);
     if(r.already)return dc('already',lang);if(r.changed)return dc('btOff',lang);return dc(r.promptShown?'btAllow':'btPanel',lang);}
    return this.desktopSettings('bluetooth',lang);}
   case 'flashlight':{
    if(!android)return dc('onlyPhone',lang);
    const r=await NativeActions.setFlashlight({enabled:d.enabled});
    return r.changed?dc(d.enabled?'flashOn':'flashOff',lang):dc(r.reason==='no_flash'?'noFlash':'flashBusy',lang);}
   case 'brightness':case 'brightness-set':{
    const req=d.type==='brightness-set'?{action:'set',percent:d.percent}:{action:d.action};
    if(android){const r=await NativeActions.setBrightness(req);return r.changed?dc('brightnessAt',lang,{n:r.percent??0}):dc(r.reason==='needs_permission'?'brightnessPermission':'failed',lang);}
    if(desk){const r=await desk.invoke('deviceControl',{action:'brightness',mode:req.action,percent:req.percent});return r?.done?dc('brightnessAt',lang,{n:r.percent}):dc('noLaptopScreen',lang);}
    return dc('onlyApps',lang);}
   case 'dnd':{
    if(android){const r=await NativeActions.setDoNotDisturb({enabled:d.enabled});return r.changed?dc(d.enabled?'dndOn':'dndOff',lang):dc(r.reason==='needs_permission'?'dndPermission':'failed',lang);}
    return this.desktopSettings('dnd',lang);}
   case 'panel':{
    if(android){await NativeActions.openPanel({panel:d.panel});return dc('panelOpened',lang);}
    return this.desktopSettings(d.panel,lang);}
   case 'battery':{
    let pct:number|null=null,charging=false;
    if(android){const r=await NativeActions.getDeviceState();pct=r.battery;charging=r.charging;}
    else if(desk){const r=await desk.invoke('deviceControl',{action:'battery'});if(r?.done){pct=r.battery;charging=!!r.charging;}}
    else{const b=await (navigator as Navigator&{getBattery?:()=>Promise<{level:number;charging:boolean}>}).getBattery?.().catch(()=>undefined);if(b){pct=Math.round(b.level*100);charging=b.charging;}}
    return pct!==null&&pct>=0?dc('battery',lang,{n:pct,c:charging?dc('charging',lang):''}):dc('noBattery',lang);}
   case 'announce':{
    if(!android)return dc('onlyPhone',lang);
    const r=await NativeActions.setNotificationAnnouncements({enabled:d.enabled});
    try{localStorage.setItem(ANNOUNCE_KEY,d.enabled?'1':'0');}catch{}
    if(d.enabled&&!r.access){void NativeActions.openPermissionSettings({target:'notifications'}).catch(()=>undefined);return dc('needAccess',lang);}
    return dc(d.enabled?'announceOn':'announceOff',lang);}
  }
 }
 /** Windows: these switches live in Settings — open the right page. Browser: not possible. */
 private async desktopSettings(panel:string,lang:Lang):Promise<string>{
  const desk=desktopBridge();if(!desk)return dc('onlyApps',lang);
  const r=await desk.invoke('deviceControl',{action:'settings',panel});return r?.panelOpened?dc('panelOpened',lang):dc('failed',lang);
 }
 private async placeCall(number:string,who:string,lang:Lang):Promise<string>{
  const r=await NativeActions.placeCall({number});
  return r.placed?dc('calling',lang,{who}):dc('dialerOpened',lang,{who});
 }
 /** New notification while Svara is open: say who it's from, ask "read it?"; "no" (వద్దు / नहीं) keeps it silent. */
 private onNotification(e:{key:string;app:string;title:string}){
  if(this.state()==='listening'||this.state()==='speaking'||this.pendingConfirm)return;
  const lang:Lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';
  const question=this.ask(lang,dc('newNotification',lang,{who:e.title||e.app,app:e.app}),async()=>{
   const n=await NativeActions.readNotification({key:e.key});
   return n.found?[n.title,n.text].filter(Boolean).join('. '):dc('gone',lang);},dc('silent',lang));
  this.lastCommand.update(c=>({id:c.id+1,text:'🔔 '+(e.title||e.app)}));
  this.followUp=true;this.setReply(question);
  if(this.speakingSupported)this.speak(question);else this.listenAgain();
 }
 /** Everything the device-control chain doesn't own goes to the SDK skills (chat, calculator, time/date); unknown → what Svara can do. */
 private async answerWithSkills(command:string,id:number,asked=command){
  const appLang:Lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';
  let answer:string;
  try{
   // Time/date asked in Telugu or Hindi are answered in that language: ask the SDK in the asker's words when it can.
   const text=asked!==command&&this.core.assistant.accessOf(asked)?asked:command;
   answer=this.core.assistant.accessOf(text)?(await this.core.assistant.ask(text)).text:'';
  }catch{answer='';}
  if(!answer||answer===SYSTEM.notUnderstood.en||answer===SYSTEM.notUnderstood.te||answer===SYSTEM.notUnderstood.hi){
   const lang=detectLang(asked,appLang);
   // Loaded on first use, so the app opens fast: distances, products, software topics.
   const [{parseTrip},{productOf,storeActions,PRODUCT_TEXT},{learnTopic,techOf,techIn,docsSite,videoLessons},{lookUp,lookUpTitle,queryOf,bareSubject},{braveImages,braveSearch,duckDuckGo,findAnswer,mdnSearch,hasServer,isCurrent:isCurrentQ}]=await Promise.all([import('./geo'),import('./products'),import('./tech'),import('./knowledge'),import('./web-search')]);
   if(this.lastCommand().id!==id)return;
   // "Hyderabad nundi Vizag ki entha duram?": approximate road distance worked out on the device, plus route buttons.
   const trip=parseTrip(asked);
   if(trip){await this.answerTrip(trip,asked,id,lang);return;}
   // "iPhone 16 ekkada konali": store buttons (each store's own search) and, with a Brave key, pictures.
   const product=learnTopic(asked)?null:productOf(asked);
   if(product){
    this.extras.set({id,actions:storeActions(product),images:[]});
    const key=this.pref.onlineAnswers()?await this.searchKey.get().catch(()=>''):'';
    const ik=AnswerCache.key('images','*',product);
    const hit=await this.answers.get(ik);
    const images:string[]=hit?JSON.parse(hit):this.pref.onlineAnswers()?await braveImages(product,key).catch(()=>[]):[];
    if(!hit&&images.length)void this.answers.set(ik,JSON.stringify(images),AnswerCache.ttl('images'));
    if(this.lastCommand().id!==id)return;
    this.extras.set({id,actions:storeActions(product),images});
    this.deliver(asked,PRODUCT_TEXT[lang].replace('{p}',product),asked.toLowerCase(),true);
    return;
   }
   // "Learn Angular" / "python nerchukovali": a short intro plus places to learn it (buttons under the reply).
   const learn=learnTopic(asked);
   if(learn){
    this.setReply(LOOKING[lang]);this.state.set('thinking');
    const intro=this.pref.onlineAnswers()?await lookUpTitle(learn.title,lang).catch(()=>null):null;
    if(this.lastCommand().id!==id)return;
    this.extras.set({id,actions:[...learn.learn,videoLessons(learn.name,lang)],images:[]});
    const first=intro?intro.text.split(/(?<=[.!?।])\s+/u).slice(0,2).join(' ')+' ':'';
    this.deliver(asked,first+LEARN[lang].replace('{name}',learn.name),asked.toLowerCase());
    return;
   }
   // Panchangam (tithi, nakshatram, rahu kalam, next amavasya …): computed on this phone for the person's town — offline,
   // exact, instant. A town named in the question wins; then the home town (Settings); else Hyderabad, said so.
   const pa=panchangamAsk(asked);
   if(pa){
    const {DEFAULT_PLACE,PLACE_NOTE,findPlace,panchangamAnswer}=await import('./panchangam');
    const home=this.pref.homeTown().trim();
    const place=findPlace(asked,home)??(home?await placeOf(home).catch(()=>null):null)??DEFAULT_PLACE;
    if(this.lastCommand().id!==id)return;
    const out=panchangamAnswer(pa,Date.now(),place,lang,asked);
    const note=place===DEFAULT_PLACE&&pa.kind==='day'?PLACE_NOTE[lang]:'';
    this.deliver(asked,out.detail+(note?'\n\n'+note:''),asked.toLowerCase(),false,out.spoken);
    return;
   }
   // Ask-anything server (like ChatGPT: understands the whole question, checks several web sources when it depends on
   // today / a place / prices, answers in the user's language): first, when configured and online.
   // A follow-up ("Telugulo cheppu", "inka cheppu", "adi ekkada") goes with the question just answered (2 minutes);
   // the reply language is what was asked for, or Telugu / Hindi written in English letters.
   if(Date.now()-this.talkAt>600000)this.chat=[];
   const prev=this.lastAsk&&FOLLOW_UP.test(asked)?this.lastAsk:null;
   if(this.pref.onlineAnswers()&&hasAi()&&(asked.trim().split(/\s+/).length>=2||prev)){
    const al=answerLang(asked,lang);
    this.setReply(LOOKING[al]);this.state.set('thinking');
    // Only a language ("Telugulo cheppu", "in Hindi"): Svara re-asks the same question itself, with no conversation —
    // the same cache entry everyone shares, so usually no AI call at all.
    const askQ=prev&&LANGUAGE_ONLY.test(asked.trim())?prev.q:asked;
    const ck=AnswerCache.key('ai2',al,askQ!==asked?askQ:prev?asked+' ⟵ '+prev.q:asked);
    const cachedAi=await this.answers.get(ck);
    const ai=cachedAi?JSON.parse(cachedAi) as AiAnswer:await askAi(askQ,al,this.pref.homeTown().trim()||undefined,30000,askQ!==asked?[]:this.chat);
    if(this.lastCommand().id!==id)return;
    if(ai==='blocked'){this.deliver(asked,REFUSE_EXPLICIT[lang],asked.toLowerCase(),true);return;}
    if(ai){
     if(!cachedAi)void this.answers.set(ck,JSON.stringify(ai),AnswerCache.ttl(isCurrentQ(asked)?'current':'answer'));
     // A follow-up continues the same subject: "Telugulo cheppu" twice still means Tirupati.
     this.chat=[...this.chat,{q:askQ,a:(ai.spoken||ai.detail).slice(0,500)}].slice(-4);this.talkAt=Date.now();
     this.deliver(asked,ai.detail,asked.toLowerCase(),false,ai.spoken);return;}
   }
   // General question ("who is Abdul Kalam", "Hyderabad ante enti", "Angular ante enti"), if online and allowed.
   const topic=this.pref.onlineAnswers()?queryOf(asked):null;
   let found=null;
   if(topic){
    this.setReply(LOOKING[lang]);this.state.set('thinking');
    // Free sources first (Wikipedia, DuckDuckGo, MDN), best answer wins; Brave only last (web-search.ts). Software: its exact article ("Angular" = the web
    // framework, not angular momentum) plus the technology's own docs and MDN.
    const key=await this.searchKey.get().catch(()=>'');
    const brave=!!key||hasServer();
    const tech=techOf(topic)??techIn(asked);
    const exact=techOf(topic);
    const site=tech?docsSite(tech):null;
    const docs=tech&&tech.learn.some(l=>l.label==='MDN')?[(q:string)=>mdnSearch(q)]:undefined;
    const braveDocs=tech&&brave&&site?(q:string)=>braveSearch(q,key,6000,site):undefined;
    const question=exact?exact.name+' '+(exact.title.match(/\(([^)]+)\)/)?.[1]??'software'):topic;
    const ck=AnswerCache.key('answer',lang,question);
    const cached=await this.answers.get(ck);
    if(cached)found={text:cached};
    else found=await findAnswer(question,lang,{wiki:exact?(_q,l)=>lookUpTitle(exact.title,l):lookUp,ddg:q=>duckDuckGo(q),docs,brave:brave?q=>braveSearch(q,key):undefined,braveDocs});
    if(found&&!cached)void this.answers.set(ck,found.text,AnswerCache.ttl(isCurrentQ(question)?'current':'answer'));
    if(tech&&found)this.extras.set({id,actions:[...tech.learn,videoLessons(tech.name,lang)],images:[]});
    if(this.lastCommand().id!==id)return;
   }
   const bare=topic?null:bareSubject(asked);
   if(!found&&bare){this.pendingTopic={topic:bare,expires:Date.now()+60_000};answer=CLARIFY[lang].split('{topic}').join(bare);}
   else answer=found?found.text:topic&&navigator.onLine!==false?NOT_FOUND[lang].replace('{topic}',topic.length>60?topic.slice(0,57)+'…':topic)
    :SYSTEM.notUnderstood[lang]+' '+HELP[lang]+' '+(this.pref.onlineAnswers()?OFFLINE[lang]:NO_AI[lang]);
  }
  if(this.lastCommand().id!==id)return; // a newer command replaced this one while the skill ran
  this.deliver(asked,answer,asked.toLowerCase());
 }
 /** Distance + drive time from the built-in place list (no internet); "from here" uses location only when asked. */
 private async answerTrip(trip:Trip,asked:string,id:number,lang:Lang){
  // "Searching…" first, so the answer doesn't pop out unnaturally fast.
  const started=Date.now();this.setReply(LOOKING[lang]);this.state.set('thinking');
  const {TRIP_TEXT,crowKm,duration,estimate,findPlace,loadPlaces,tripActions,travelLines}=await import('./geo');
  await loadPlaces();
  // Built-in list first (offline); any other village/town in India from its encyclopedia coordinates (online).
  const online=this.pref.onlineAnswers()&&navigator.onLine!==false;
  const resolve=async(name:string)=>findPlace(name)??(online?await (await import('./knowledge')).placeFromWiki(name).catch(()=>null):null);
  const [to,fromPlace]=await Promise.all([resolve(trip.to),trip.from?resolve(trip.from):Promise.resolve(null)]);
  let from:{lat:number;lng:number}|null=fromPlace;
  if(!trip.from&&to)from=await hereNow();
  if(this.lastCommand().id!==id)return;
  const fromName=trip.from?fromPlace?.name??trip.from:null;
  const toName=to?.name??trip.to;
  let text:string,km:number|null=null;
  // A village / town not in the app's list or the encyclopedia: Svara's answer server (live search) works it out.
  if((!to||(trip.from&&!from))&&online&&hasAi()){
   const ai=await askAi(asked,lang,this.pref.homeTown().trim()||undefined,30000,this.chat);
   if(this.lastCommand().id!==id)return;
   if(ai&&ai!=='blocked'){this.deliver(asked,ai.detail,asked.toLowerCase(),true,ai.spoken);return;}
  }
  if(!to||(trip.from&&!from))text=TRIP_TEXT.unknown[lang].replace('{p}',!to?trip.to:trip.from!);
  else if(!from)text=TRIP_TEXT.noLocation[lang].replace('{b}',toName);
  else{
   const e=estimate(crowKm(from,to));km=e.roadKm;
   text=(trip.from?TRIP_TEXT.distance[lang]:TRIP_TEXT.distanceHere[lang]).replace('{a}',fromName!).replace('{b}',toName).replace('{km}',e.roadKm.toLocaleString('en-IN')).replace('{t}',duration(e.minutes,lang));
   // How to get there: road, main railway stations (online), nearest airports for long trips (built-in list).
   if(fromPlace){
    const K=online?await import('./knowledge'):null;
    const [s1,s2]=K?await Promise.all([K.mainStation(fromPlace).catch(()=>null),K.mainStation(to).catch(()=>null)]):[null,null];
    if(this.lastCommand().id!==id)return;
    text+=' '+travelLines({...fromPlace,name:fromName!},{...to,name:toName},e.roadKm,{from:s1,to:s2},lang).join(' ');
   }
  }
  const wait=900-(Date.now()-started);if(wait>0)await new Promise(r=>setTimeout(r,wait));
  if(this.lastCommand().id!==id)return;
  this.extras.set({id,actions:tripActions(fromName,toName,km,lang),images:[]});
  this.deliver(asked,text,asked.toLowerCase(),true);
 }
 /** Learns a person's voice by talking: three short sentences after beeps, then greets them by name from then on. */
 private async learnPerson(name:string,command:string){
  const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';const q=command.toLowerCase();
  const fill=(t:string)=>t.split('{name}').join(name);
  if(Capacitor.getPlatform()!=='android'){this.deliver(command,PEOPLE_TEXT.onlyPhone[lang],q);return;}
  const userKey=await this.core.userKey();
  if(!await SvaraVoice.listPeople({userKey}).then(r=>r.available).catch(()=>false)){this.deliver(command,PEOPLE_TEXT.noModel[lang],q);return;}
  const say=async(t:string)=>{this.setReply(t);if(this.pref.speakReplies())await SvaraVoice.speak({text:t,language:lang,rate:this.rate()}).catch(()=>undefined);};
  this.conversation=false;this.log('Learning the voice of '+name);
  try{
   await SvaraVoice.startEnrollment({userKey,language:lang,personName:name});
   await say(fill(PEOPLE_TEXT.start[lang]));
   for(let tries=0;;tries++){
    if(tries>8){await SvaraVoice.cancelEnrollment().catch(()=>undefined);await say(PEOPLE_TEXT.gaveUp[lang]);this.state.set('idle');return;}
    this.state.set('listening');
    const r=await SvaraVoice.recordEnrollmentSample();
    this.state.set('thinking');
    if(r.reason==='cancelled'){await SvaraVoice.cancelEnrollment().catch(()=>undefined);this.state.set('idle');return;}
    if(r.collected>=r.required){
     const f=await SvaraVoice.finishEnrollment();
     if(f.enrolled)break;
     await say(PEOPLE_TEXT.again[lang]);continue;}
    await say(!r.accepted?PEOPLE_TEXT.again[lang]:r.collected===r.required-1?PEOPLE_TEXT.last[lang]:PEOPLE_TEXT.more[lang]);
   }
   this.speakerName.set(name);this.log('Learned the voice of '+name);
   this.deliver(command,fill(PEOPLE_TEXT.done[lang]),q);
  }catch{await SvaraVoice.cancelEnrollment().catch(()=>undefined);this.deliver(command,PEOPLE_TEXT.failed[lang],q);}
 }
 /** Capabilities / Privacy Policy / Terms / FAQ read aloud: the long legal text loads only when asked for. */
 private async answerDisclosure(kind:'cap'|'privacy'|'terms'|'faq',command:string,q:string){
  const {CAPABILITIES,FAQ,PRIVACY,TERMS}=await import('./assistant-disclosures');
  const answer=kind==='cap'?'I can: '+CAPABILITIES.filter(c=>c.state==='Available'||c.state==='Limited').map(c=>c.name+' — '+c.detail).join(' ')+' For every feature and its limitations, open What Svara Can Do.'
   :kind==='privacy'?'Privacy Policy: '+PRIVACY.map(([h,d])=>h+': '+d).join(' ')
   :kind==='terms'?'Terms and Conditions: '+TERMS.map(([h,d])=>h+': '+d).join(' ')
   :'Frequently asked questions: '+FAQ.slice(0,5).map(x=>x.q+' '+x.a).join(' ')+' Open FAQs to read all answers.';
  this.deliver(command,answer,q);
 }
 private deliver(command:string,answer:string,q:string,noHistory=false,spoken?:string){
 if(this.conversation&&this.pref.speakReplies()&&this.speakingSupported){if(VoiceService.DONE.test(command.trim().replace(/[.!?।]+$/u,'')))this.conversation=false;else this.followUp=true;}
 this.setReply(answer);if(!noHistory&&!/(whatsapp|message|sms|notification|location|where am i|distance|directions|route|చదువు|మెసేజ్|संदेश|call|dial|phone|privacy|terms|conditions|capabilities|faq|alarm|reminder|అలారం|अलार्म|\+?\d[\d\s()-]{6,}\d)/i.test(q))this.pref.addHistory(command,spoken??answer);if(this.pref.speakReplies()&&this.speakingSupported){this.speak(spoken??(isMarkdown(answer)?plainText(answer):answer));}else this.state.set('idle');}
 speak(input:string){const text=localizeReply(input,this.voiceLang());
  // One path everywhere: Android device TTS, or (browser/Windows) an installed Indian voice, sentence by sentence so
  // the whole answer is read. Voice language = the reply's language (Telugu reply → Telugu voice).
  const lang=detectLang(text,'en');const rate=this.rate();
  if(Capacitor.getPlatform()!=='android'&&!this.speakingSupported){this.state.set('idle');return;}
  // Browser / Windows with no voice for this language (Chrome has no Telugu voice): the note on screen already says
  // so. Do not flip to "speaking" and back — that flashed the whole screen on every reply or tap.
  if(Capacitor.getPlatform()!=='android'&&this.voiceMissing()===lang){this.listenAgain();return;}
  this.state.set('speaking');
  void SvaraVoice.speak({text,language:lang,rate}).then(()=>{if(this.voiceMissing()===lang)this.voiceMissing.set(null);}).catch(e=>{this.missingVoice(e,lang);this.followUp=false;}).finally(()=>{if(this.state()==='speaking')this.state.set('idle');this.listenAgain();});}
 /** Language with no installed voice (Telugu/Hindi); the screen offers to install it. Cleared once a reply is spoken. */
 readonly voiceMissing=signal<Lang|null>(null);
 /** Buttons (learn, route, hotels, stores) and pictures shown under the reply of command `id`. */
 readonly extras=signal<{id:number;actions:{label:string;url:string}[];images:string[]}|null>(null,{equal:()=>false});
 private missingVoice(e:unknown,lang:Lang):boolean{const miss=(e as {code?:string})?.code==='VOICE_MISSING';if(miss)this.voiceMissing.set(lang);return miss;}
 /** Opens the Android voice installer (Google Speech Services) for Telugu/Hindi; false where that isn't possible. */
 async installVoice():Promise<boolean>{const lang=this.voiceMissing()??this.voiceLang();const r=await SvaraVoice.installVoice({language:lang}).catch(()=>({opened:false}));return r.opened;}
 /** Voice language chosen in Settings (en/te/hi). */
 private voiceLang():Lang{return VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';}
 /** Every reply is shown (and spoken) in the chosen voice language when Svara knows the translation. */
 private setReply(text:string){this.reply.set(localizeReply(text,this.voiceLang()));}
 private rate():number{return {slow:0.8,normal:0.95,fast:1.15}[this.pref.speechRate()];}
 /** Every installed language listens to the same sentence; keep the reading Svara understands (main language first). */
 private others():SvaraVoiceLanguage[]{const main=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';return (['en','te','hi'] as const).filter(l=>l!==main);}
 /**
  * The same sentence heard by every installed language (Telugu, Hindi, English): a command Svara understands wins;
  * otherwise (a question) the reading the recogniser was most sure of, the chosen language winning near-ties.
  */
 private pickHeard(r:{text:string;confidence?:number;alternatives?:{language:string;text:string;confidence?:number}[]}):string{
  const heard=[{text:r.text,conf:(r.confidence??0)+0.1},...(r.alternatives??[]).map(a=>({text:a.text,conf:a.confidence??0}))].map(o=>({...o,text:(o.text??'').trim()})).filter(o=>o.text);
  // "ఓపెన్ ది యూట్యూబ్" = "open the youtube": each Telugu / Hindi-letter option is tried in English letters right after it.
  const options=heard.flatMap(o=>INDIC.test(o.text)&&this.latin(o.text)!==o.text?[o,{text:this.latin(o.text),conf:o.conf-0.01}]:[o]);
  const understood=(t:string)=>parseOfflineIntent(t).type!=='unknown'||!!parseDeviceCommand(t)||!!this.core.assistant.accessOf(t)||!!parseLanguageSwitch(t);
  const command=options.find(o=>understood(o.text));
  if(command)return command.text;
  return options.slice().sort((a,b)=>b.conf-a.conf)[0]?.text??'';
 }
 constructor(){effect(()=>this.core.assistant.setLanguage(this.voiceLang()));
  void import('./romanize').then(m=>this.rz=m).catch(()=>undefined);
  effect(()=>{if(this.state()!=='speaking'&&this.reading()!==null)this.reading.set(null);});
  if(Capacitor.getPlatform()==='android'){
   // Mirror the popup to the card over other apps while Svara answers in the background.
   effect(()=>{
    const open=this.popup(),bg=this.background(),st=this.state(),heard=this.transcript(),reply=this.reply();
    if(!bg)return;
    if(!open){void SvaraVoice.wakePopup({show:false}).catch(()=>undefined);this.background.set(false);return;}
    const lang=VOICE_CODE[this.pref.language() as SvaraLanguage]??'en';
    const title=st==='listening'?POPUP_TITLE.listening[lang]:st==='thinking'?POPUP_TITLE.thinking[lang]:'Svara';
    void SvaraVoice.wakePopup({show:true,state:st==='listening'?'listening':st==='thinking'?'thinking':'speaking',title,heard:heard||undefined,text:st==='listening'&&heard?undefined:(isMarkdown(reply)?plainText(reply):reply)||undefined}).catch(()=>undefined);
   });
   // Conversation over: the volume "Hey Svara" raised goes back.
   effect(()=>{if(!this.popup())void SvaraVoice.restoreVolume().catch(()=>undefined);});
   // Back on screen: the in-app card takes over.
   if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(!document.hidden&&this.background()){this.background.set(false);void SvaraVoice.wakePopup({show:false}).catch(()=>undefined);}});
  }if(Capacitor.getPlatform()==='android')void NativeActions.addListener('notification',e=>this.onNotification(e)).catch(()=>undefined);}
 ngOnDestroy(){this.selectedContact=null;this.awaitingPhoneNumber=false;this.stop();}
}
