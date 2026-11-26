import type { Lang, Reply, Skill } from '../types.js';
import { cleanName, findByName, listNames } from './text-utils.js';

/**
 * What a PG/hostel app gives Svara. The host's API must already restrict results to properties the signed-in user
 * owns or manages (server-side); Svara only formats what it is given.
 */
export interface RentDue { residentId: string; name: string; room?: string; amountDue: number; dueDate?: string }
export interface RentPaid { residentId: string; name: string; room?: string; amountPaid: number; paidOn?: string }

/**
 * What a PG/hostel app gives Svara. The host's API must already restrict results to properties the signed-in user
 * owns or manages (server-side); Svara only formats what it is given.
 *
 * Svara never changes records on its own: reads come back as answers, and every change is either confirmed by
 * the user ("yes") or opened as a screen in the host app for the user to finish and save by hand.
 */
export interface RentPort {
  unpaid(): Promise<RentDue[]>;
  /** Send the app's normal rent reminder (push/email/etc.) to one resident. */
  remind(residentId: string): Promise<{ sent: boolean }>;
  /** Residents who have paid this cycle. Optional: without it, "has everyone paid?" answers from unpaid() alone. */
  paid?(): Promise<RentPaid[]>;
  /** Show a rent list inside the host app (read-only view or an unsaved draft the user can edit, export or share). */
  showList?(list: { kind: 'unpaid' | 'paid' | 'all'; unpaid: RentDue[]; paid: RentPaid[] }): Promise<{ shown: boolean }>;
  /**
   * Open the host app's "record rent payment" screen, prefilled when a resident is known. The host must NOT save
   * anything here: the user adds the receipt/attachment and taps Save themselves.
   */
  openPayment?(residentId?: string): Promise<{ opened: boolean }>;
}

export interface RentSkillOptions { currency?: string; /** Residents named per spoken answer. Default 5. */ speakLimit?: number }

const LOCALE: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

const MANUAL_ATTACH = {
  en: 'Please add the payment receipt or screenshot yourself and tap Save. I won’t save anything on my own.',
  te: 'పేమెంట్ రసీదు లేదా స్క్రీన్‌షాట్ మీరే మాన్యువల్‌గా అటాచ్ చేసి Save నొక్కండి. నేను ఏదీ సొంతంగా సేవ్ చేయను.',
  hi: 'कृपया पेमेंट की रसीद या स्क्रीनशॉट खुद अटैच करें और Save दबाएँ. मैं अपने आप कुछ भी सेव नहीं करूँगा.'
};

export function pgRentSkill(port: RentPort, options: RentSkillOptions = {}): Skill {
  const currency = options.currency ?? 'INR';
  const speakLimit = options.speakLimit ?? 5;
  const money = (n: number, lang: Lang) => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  const due = async () => (await port.unpaid()).filter(r => r.amountDue > 0).sort((a, b) => b.amountDue - a.amountDue);
  const paidList = async () => port.paid ? (await port.paid()).filter(r => r.amountPaid > 0) : [];
  const room = (r: { room?: string }, t: (x: { en: string; te: string; hi: string }) => string) => r.room ? ` (${t({ en: 'room', te: 'రూమ్', hi: 'कमरा' })} ${r.room})` : '';
  const named = (names: string[], lang: Lang, t: (x: { en: string; te: string; hi: string }) => string) => {
    const shown = names.slice(0, speakLimit);
    const more = names.length - shown.length;
    return listNames(shown, lang, speakLimit) + (more > 0 ? t({ en: `, and ${more} more`, te: `, ఇంకా ${more} మంది`, hi: `, और ${more} लोग` }) : '');
  };

  return {
    id: 'pg-rent',
    intents: {
      listUnpaid: {
        access: 'personal',
        patterns: {
          en: ['who (hasnt|has not|havent|have not|didnt|did not) paid [the] rent [yet]', '(list|show) [the] (unpaid|pending) rent', '(show|list) [the] rent (dues|defaulters)', 'rent (pending|dues) [list]', 'who owes rent'],
          te: ['అద్దె కట్టని వాళ్ళు ఎవరు', 'రెంట్ కట్టని వాళ్ళు ఎవరు', 'రెంట్ ఎవరు కట్టలేదు', 'అద్దె ఎవరు కట్టలేదు', 'rent kattani vaallu evaru', 'rent evaru kattaledu'],
          hi: ['किराया किसने नहीं दिया', 'किसका किराया बाकी है', 'रेंट किसने नहीं दिया', 'rent kisne nahi diya', 'kiska rent baaki hai']
        },
        run: async ({ lang, t, memory }) => {
          const list = (await port.unpaid()).filter(r => r.amountDue > 0).sort((a, b) => b.amountDue - a.amountDue);
          memory.set('pg.unpaid', list);
          if (!list.length) return { text: t({ en: 'Everyone has paid rent. Nothing is pending.', te: 'అందరూ అద్దె కట్టారు. ఏదీ పెండింగ్ లేదు.', hi: 'सबने किराया दे दिया है. कुछ भी बाकी नहीं है.' }), data: [] };
          const total = list.reduce((s, r) => s + r.amountDue, 0);
          const shown = list.slice(0, speakLimit).map(r => `${r.name}${r.room ? ` (${t({ en: 'room', te: 'రూమ్', hi: 'कमरा' })} ${r.room})` : ''} ${money(r.amountDue, lang)}`);
          const more = list.length - shown.length;
          const moreText = more > 0 ? t({ en: `, and ${more} more`, te: `, ఇంకా ${more} మంది`, hi: `, और ${more} लोग` }) : '';
          return {
            text: t({
              en: `${list.length} resident${list.length === 1 ? ' hasn’t' : 's haven’t'} paid: ${shown.join(', ')}${moreText}. Total pending ${money(total, lang)}.`,
              te: `${list.length} మంది అద్దె కట్టలేదు: ${shown.join(', ')}${moreText}. మొత్తం పెండింగ్ ${money(total, lang)}.`,
              hi: `${list.length} लोगों ने किराया नहीं दिया: ${shown.join(', ')}${moreText}. कुल बाकी ${money(total, lang)}.`
            }),
            data: list
          };
        }
      },
      totalPending: {
        access: 'personal',
        patterns: {
          en: ['how much rent is (pending|due|left)', '(total|what is the total) (pending|due) rent', 'total rent (pending|due)'],
          te: ['ఎంత అద్దె రావాలి', 'మొత్తం ఎంత పెండింగ్', 'ఎంత రెంట్ రావాలి', 'entha rent raavali'],
          hi: ['कितना किराया बाकी है', 'कुल कितना किराया बाकी है', 'kitna rent baaki hai']
        },
        run: async ({ lang, t }) => {
          const list = (await port.unpaid()).filter(r => r.amountDue > 0);
          const total = list.reduce((s, r) => s + r.amountDue, 0);
          return { text: t({ en: `${money(total, lang)} is pending from ${list.length} resident${list.length === 1 ? '' : 's'}.`, te: `${list.length} మంది నుండి ${money(total, lang)} రావాలి.`, hi: `${list.length} लोगों से ${money(total, lang)} बाकी है.` }), data: { total, count: list.length } };
        }
      },
      rentStatus: {
        access: 'personal',
        patterns: {
          en: ['[has] (everyone|everybody|all) paid [the] rent', 'did (everyone|everybody|all) pay [the] rent', 'who (has|have) paid [the] rent', 'who paid [the] rent', '[show] [the] rent status', 'rent (status|update)'],
          te: ['rent pay chesara', '(andaru|anni) rent pay chesara', 'rent (kattara|kattaara|katteshara)', 'andaru rent (kattara|kattaara)', 'evaru rent (pay chesaru|kattaru)', 'rent status [cheppu|chepu]', 'రెంట్ పే చేశారా', 'అద్దె కట్టారా', 'అందరూ అద్దె కట్టారా', 'అందరూ రెంట్ కట్టారా', 'ఎవరు అద్దె కట్టారు', 'రెంట్ స్టేటస్ [చెప్పు]'],
          hi: ['[kya] (sabne|sab ne) rent (de diya|diya|pay kiya)', 'kisne rent (diya|de diya|pay kiya)', 'rent status [batao]', 'क्या सबने किराया दे दिया', 'किसने किराया दिया', 'रेंट स्टेटस [बताओ]']
        },
        run: async ({ lang, t, memory }) => {
          const [unpaid, paid] = await Promise.all([due(), paidList()]);
          memory.set('pg.unpaid', unpaid);
          memory.set('pg.paid', paid);
          const total = unpaid.reduce((s, r) => s + r.amountDue, 0);
          const paidPart = port.paid
            ? (paid.length
              ? t({ en: `${paid.length} paid: ${named(paid.map(r => r.name), lang, t)}. `, te: `${paid.length} మంది కట్టారు: ${named(paid.map(r => r.name), lang, t)}. `, hi: `${paid.length} लोगों ने दिया: ${named(paid.map(r => r.name), lang, t)}. ` })
              : t({ en: 'Nobody has paid yet. ', te: 'ఇంకా ఎవరూ కట్టలేదు. ', hi: 'अभी तक किसी ने नहीं दिया. ' }))
            : '';
          const unpaidPart = unpaid.length
            ? t({
              en: `${unpaid.length} not paid: ${named(unpaid.map(r => `${r.name}${room(r, t)} ${money(r.amountDue, lang)}`), lang, t)}. Total pending ${money(total, lang)}.`,
              te: `${unpaid.length} మంది కట్టలేదు: ${named(unpaid.map(r => `${r.name}${room(r, t)} ${money(r.amountDue, lang)}`), lang, t)}. మొత్తం పెండింగ్ ${money(total, lang)}.`,
              hi: `${unpaid.length} लोगों ने नहीं दिया: ${named(unpaid.map(r => `${r.name}${room(r, t)} ${money(r.amountDue, lang)}`), lang, t)}. कुल बाकी ${money(total, lang)}.`
            })
            : t({ en: 'Everyone has paid. Nothing is pending.', te: 'అందరూ కట్టారు. ఏదీ పెండింగ్ లేదు.', hi: 'सबने दे दिया है. कुछ भी बाकी नहीं है.' });
          return { text: paidPart + unpaidPart, data: { paid, unpaid, totalPending: total } };
        }
      },
      prepareList: {
        access: 'personal',
        patterns: {
          en: ['(prepare|make|create|generate) [a|the] [rent] list', '(prepare|make|create|generate) [a|the] list of [the] (unpaid|pending|paid) [residents] [rent]', '(prepare|make|create|generate) [a|the] (unpaid|pending|paid|rent) list'],
          te: ['[rent] list prepare (chey|cheyi|cheyyi|chesi pettu|chey ra|cheyandi)', '(kattani|pending) vaalla list (prepare chey|cheyi|ivvu|chupinchu)', 'కట్టని వాళ్ళ లిస్ట్ [తయారు] (చెయ్యి|చేయి|ఇవ్వు|చూపించు)', 'రెంట్ లిస్ట్ (తయారు చెయ్యి|ప్రిపేర్ చెయ్యి|చేయి)'],
          hi: ['[rent] list (banao|bana do|taiyar karo)', 'baaki logon ki list (banao|do|dikhao)', 'किराया लिस्ट (बनाओ|बना दो|तैयार करो)', 'बाकी लोगों की लिस्ट (बनाओ|दो|दिखाओ)']
        },
        run: async ({ lang, t, utterance }) => {
          const said = utterance.text.toLowerCase();
          const kind: 'unpaid' | 'paid' | 'all' = /\bpaid\b/.test(said) && !/unpaid/.test(said) ? 'paid' : /(unpaid|pending|kattani|baaki|కట్టని|बाकी)/.test(said) ? 'unpaid' : 'all';
          const [unpaid, paid] = await Promise.all([due(), paidList()]);
          const shown = port.showList ? (await port.showList({ kind, unpaid, paid })).shown : false;
          const counts = t({
            en: `${unpaid.length} not paid${port.paid ? `, ${paid.length} paid` : ''}`,
            te: `${unpaid.length} మంది కట్టలేదు${port.paid ? `, ${paid.length} మంది కట్టారు` : ''}`,
            hi: `${unpaid.length} ने नहीं दिया${port.paid ? `, ${paid.length} ने दिया` : ''}`
          });
          const text = shown
            ? t({ en: `List ready on screen: ${counts}. Nothing is changed; you can check it, edit, share or export it.`, te: `లిస్ట్ స్క్రీన్‌పై రెడీ: ${counts}. ఏదీ మార్చలేదు; మీరు చూసి, ఎడిట్ చేసి, షేర్ లేదా ఎక్స్‌పోర్ట్ చేయవచ్చు.`, hi: `लिस्ट स्क्रीन पर तैयार है: ${counts}. कुछ नहीं बदला गया; आप देखकर बदल, शेयर या एक्सपोर्ट कर सकते हैं.` })
            : t({ en: `Here is the list: ${counts}.`, te: `ఇదిగో లిస్ట్: ${counts}.`, hi: `यह रही लिस्ट: ${counts}.` });
          return { text, data: { kind, unpaid, paid } };
        }
      },
      collectRent: {
        access: 'sensitive',
        patterns: {
          en: ['(record|add|collect|take) [the] rent [payment] [from|for] {name}', '(record|add|collect|take) [a] [rent] payment [from|for] {name}', '(record|add|collect|take) [a|the] rent payment', 'collect [the] rent', 'open [the] [rent] payment [screen|page]'],
          te: ['{name} [tho|daggara|nundi] rent pay (cheyinchu|cheyinchuko|cheyinchukondi)', 'rent pay (cheyinchuko|cheyinchu|cheyinchukondi)', '{name} rent (teesuko|thisuko|collect chey)', 'payment (open chey|open cheyi|screen open chey)', '{name} తో రెంట్ పే (చేయించు|చేయించుకో)', 'రెంట్ పే (చేయించు|చేయించుకో)', 'పేమెంట్ (ఓపెన్ చెయ్యి|ఓపెన్ చేయి)'],
          hi: ['{name} se rent (lo|le lo|collect karo)', 'rent (collect karo|le lo|pay karwao)', 'payment (kholo|open karo)', '{name} से किराया (लो|ले लो)', 'किराया (ले लो|जमा करवाओ)', 'पेमेंट (खोलो|ओपन करो)']
        },
        run: async ({ slots, lang, t }): Promise<Reply> => {
          if (!port.openPayment) return { text: t({ en: 'This app has not connected its payment screen to Svara yet.', te: 'ఈ యాప్ పేమెంట్ స్క్రీన్‌ను ఇంకా Svaraకి కనెక్ట్ చేయలేదు.', hi: 'इस ऐप ने अभी पेमेंट स्क्रीन Svara से नहीं जोड़ी है.' }) };
          const name = slots['name'] ? cleanName(slots['name']) : '';
          let who: RentDue | undefined;
          if (name) {
            const found = findByName(await due(), name, r => r.name);
            if (found.length > 1) {
              const names = listNames(found.map(r => r.room ? `${r.name} (${r.room})` : r.name), lang);
              return { text: t({ en: `I found ${names}. Please say the full name.`, te: `${names} దొరికారు. దయచేసి పూర్తి పేరు చెప్పండి.`, hi: `${names} मिले. कृपया पूरा नाम बताइए.` }) };
            }
            who = found[0];
          }
          const opened = (await port.openPayment(who?.residentId)).opened;
          if (!opened) return { text: t({ en: 'I couldn’t open the payment screen.', te: 'పేమెంట్ స్క్రీన్ ఓపెన్ చేయలేకపోయాను.', hi: 'पेमेंट स्क्रीन नहीं खोल पाया.' }) };
          const head = who
            ? t({ en: `Opened the payment screen for ${who.name}${room(who, t)}, ${money(who.amountDue, lang)} due. `, te: `${who.name}${room(who, t)} కోసం పేమెంట్ స్క్రీన్ ఓపెన్ చేశాను, ${money(who.amountDue, lang)} బాకీ. `, hi: `${who.name}${room(who, t)} के लिए पेमेंट स्क्रीन खोल दी, ${money(who.amountDue, lang)} बाकी. ` })
            : name
              ? t({ en: `${name} has no pending rent, so I opened a blank payment screen. `, te: `${name}కి పెండింగ్ అద్దె లేదు, అందుకే ఖాళీ పేమెంట్ స్క్రీన్ ఓపెన్ చేశాను. `, hi: `${name} का कोई किराया बाकी नहीं, इसलिए खाली पेमेंट स्क्रीन खोली. ` })
              : t({ en: 'Opened the payment screen. ', te: 'పేమెంట్ స్క్రీన్ ఓపెన్ చేశాను. ', hi: 'पेमेंट स्क्रीन खोल दी. ' });
          return { text: head + t(MANUAL_ATTACH), data: { residentId: who?.residentId ?? null, manualAttachment: true } };
        }
      },
      remindOne: {
        access: 'sensitive',
        patterns: {
          en: ['remind {name} [to pay] [the] [rent]', 'send [a] [rent] reminder to {name}'],
          te: ['{name} రెంట్ రిమైండర్ పంపు', '{name} అద్దె రిమైండర్ పంపు', '{name} ki (rent reminder|reminder) pampu'],
          hi: ['{name} को (रिमाइंडर|किराए का रिमाइंडर) भेजो', '{name} को किराए की याद दिलाओ', '{name} ko reminder bhejo']
        },
        run: async ({ slots, lang, t }): Promise<Reply> => {
          const name = cleanName(slots['name']);
          const list = (await port.unpaid()).filter(r => r.amountDue > 0);
          const found = findByName(list, name, r => r.name);
          if (!found.length) return { text: t({ en: `${name} has no pending rent.`, te: `${name}కి పెండింగ్ అద్దె లేదు.`, hi: `${name} का कोई किराया बाकी नहीं है.` }) };
          if (found.length > 1) {
            const names = listNames(found.map(r => r.room ? `${r.name} (${r.room})` : r.name), lang);
            return { text: t({ en: `I found ${names}. Please say the full name.`, te: `${names} దొరికారు. దయచేసి పూర్తి పేరు చెప్పండి.`, hi: `${names} मिले. कृपया पूरा नाम बताइए.` }) };
          }
          const r = found[0];
          return {
            text: t({ en: `Send a rent reminder to ${r.name} for ${money(r.amountDue, lang)}?`, te: `${r.name}కి ${money(r.amountDue, lang)} అద్దె రిమైండర్ పంపాలా?`, hi: `${r.name} को ${money(r.amountDue, lang)} किराए का रिमाइंडर भेजूँ?` }),
            confirm: {
              onYes: async () => (await port.remind(r.residentId)).sent
                ? { text: t({ en: `Reminder sent to ${r.name}.`, te: `${r.name}కి రిమైండర్ పంపాను.`, hi: `${r.name} को रिमाइंडर भेज दिया.` }) }
                : { text: t({ en: `I couldn’t send a reminder to ${r.name}.`, te: `${r.name}కి రిమైండర్ పంపలేకపోయాను.`, hi: `${r.name} को रिमाइंडर नहीं भेज पाया.` }) }
            }
          };
        }
      },
      remindAll: {
        access: 'sensitive',
        patterns: {
          en: ['remind everyone', 'remind everyone who (hasnt|has not|didnt) paid', 'send [rent] reminders to (everyone|all) [unpaid] [residents]', 'remind all [unpaid] residents'],
          te: ['అందరికీ (రిమైండర్|రెంట్ రిమైండర్) పంపు', 'అద్దె కట్టని అందరికీ రిమైండర్ పంపు', 'andariki reminder pampu'],
          hi: ['सबको रिमाइंडर भेजो', 'सबको किराए की याद दिलाओ', 'sabko reminder bhejo']
        },
        run: async ({ lang, t }): Promise<Reply> => {
          const list = (await port.unpaid()).filter(r => r.amountDue > 0);
          if (!list.length) return { text: t({ en: 'Everyone has paid. No reminders needed.', te: 'అందరూ కట్టారు. రిమైండర్లు అవసరం లేదు.', hi: 'सबने दे दिया है. रिमाइंडर की ज़रूरत नहीं.' }) };
          return {
            text: t({ en: `Send rent reminders to ${list.length} resident${list.length === 1 ? '' : 's'}?`, te: `${list.length} మందికి అద్దె రిమైండర్లు పంపాలా?`, hi: `${list.length} लोगों को किराए का रिमाइंडर भेजूँ?` }),
            confirm: {
              onYes: async () => {
                let sent = 0;
                // Bounded concurrency keeps the host API and the device responsive for large PGs.
                for (let i = 0; i < list.length; i += 5) {
                  const batch = await Promise.allSettled(list.slice(i, i + 5).map(r => port.remind(r.residentId)));
                  sent += batch.filter(b => b.status === 'fulfilled' && b.value.sent).length;
                }
                const failed = list.length - sent;
                return { text: failed
                  ? t({ en: `Sent ${sent} reminders; ${failed} could not be sent.`, te: `${sent} రిమైండర్లు పంపాను; ${failed} పంపలేకపోయాను.`, hi: `${sent} रिमाइंडर भेजे; ${failed} नहीं भेज पाया.` })
                  : t({ en: `Sent ${sent} reminders.`, te: `${sent} రిమైండర్లు పంపాను.`, hi: `${sent} रिमाइंडर भेज दिए.` }), data: { sent, failed } };
              }
            }
          };
        }
      }
    }
  };
}
