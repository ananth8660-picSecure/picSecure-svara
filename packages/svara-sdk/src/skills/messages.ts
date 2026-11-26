import type { Reply, Skill, SkillContext } from '../types.js';
import { cleanName, findByName, listNames } from './text-utils.js';

/**
 * What a messaging app (e.g. PicSecure) gives Svara. The host implements these with its own services, so messages are
 * decrypted by the host's E2EE layer, only for the signed-in user, and Svara never touches keys or the database.
 */
export interface MessagesPort {
  /** Newest-first unread messages, already decrypted for the signed-in user. `from.id` must be accepted by send(). */
  unread(limit: number): Promise<{ id: string; from: { id: string; name: string }; text: string; at: number; kind?: 'text' | 'media' }[]>;
  /** Contacts of the signed-in user whose name matches (host decides matching; Svara ranks the result). */
  findContacts(name: string): Promise<{ id: string; name: string }[]>;
  /** Send through the host's normal encrypted pipeline. */
  send(contactId: string, text: string): Promise<void>;
  /** Optional: mark messages read after they were read aloud (sends read receipts in most apps). */
  markRead?(messageIds: string[]): Promise<void>;
}

export interface MessagesSkillOptions {
  /** Messages read aloud per request. Default 5. */
  readLimit?: number;
  /** Call port.markRead() after reading aloud. Default false (no read receipts are sent by Svara). */
  markReadAfterReading?: boolean;
  maxMessageLength?: number;
}

export function messagesSkill(port: MessagesPort, options: MessagesSkillOptions = {}): Skill {
  const limit = Math.min(Math.max(options.readLimit ?? 5, 1), 20);
  const maxLen = options.maxMessageLength ?? 1000;

  const confirmSend = async (ctx: SkillContext, rawName: string, rawMessage: string): Promise<Reply> => {
    const { t } = ctx;
    const message = rawMessage.trim().slice(0, maxLen);
    if (!message) return { text: t({ en: 'What should the message say?', te: 'మెసేజ్‌లో ఏమి రాయాలి?', hi: 'मैसेज में क्या लिखूँ?' }) };
    const name = cleanName(rawName);
    const found = findByName(await port.findContacts(name), name, c => c.name);
    if (!found.length) return { text: t({ en: `I couldn’t find ${name} in your contacts.`, te: `మీ కాంటాక్ట్స్‌లో ${name} కనబడలేదు.`, hi: `आपके कॉन्टैक्ट्स में ${name} नहीं मिला.` }) };
    if (found.length > 1) {
      const names = listNames(found.map(c => c.name), ctx.lang);
      return { text: t({ en: `I found ${names}. Please say the full name.`, te: `${names} దొరికారు. దయచేసి పూర్తి పేరు చెప్పండి.`, hi: `${names} मिले. कृपया पूरा नाम बताइए.` }) };
    }
    const to = found[0];
    return {
      text: t({ en: `Send “${message}” to ${to.name}?`, te: `${to.name}కి “${message}” పంపాలా?`, hi: `${to.name} को “${message}” भेजूँ?` }),
      data: { to: to.name, message },
      confirm: {
        onYes: async () => {
          await port.send(to.id, message);
          ctx.memory.set('messages.lastSender', to);
          return { text: t({ en: `Sent to ${to.name}.`, te: `${to.name}కి పంపాను.`, hi: `${to.name} को भेज दिया.` }) };
        }
      }
    };
  };

  return {
    id: 'messages',
    intents: {
      unreadCount: {
        access: 'personal',
        patterns: {
          en: ['how many (unread|new) messages [do i have]', '(do i have|any) (new|unread) messages', 'any messages'],
          te: ['నాకు ఎన్ని మెసేజ్‌లు వచ్చాయి', 'కొత్త మెసేజ్‌లు ఉన్నాయా', 'మెసేజ్‌లు ఏమైనా వచ్చాయా', 'messages (unnaya|vachaya)', 'new messages unnaya'],
          hi: ['कितने (नए|अनपढ़े) मैसेज हैं', 'कोई नया मैसेज है', 'कोई मैसेज आया है', 'koi naya message hai', 'kitne message aaye']
        },
        run: async ({ t }) => {
          const n = (await port.unread(50)).length;
          return { text: n === 0
            ? t({ en: 'You have no unread messages.', te: 'మీకు చదవని మెసేజ్‌లు లేవు.', hi: 'आपके कोई अनपढ़े मैसेज नहीं हैं.' })
            : t({ en: `You have ${n} unread message${n === 1 ? '' : 's'}.`, te: `మీకు ${n} చదవని మెసేజ్‌లు ఉన్నాయి.`, hi: `आपके ${n} अनपढ़े मैसेज हैं.` }) };
        }
      },
      readUnread: {
        access: 'personal',
        patterns: {
          en: ['read [my] [new|unread|latest] messages', 'read [out] [my] messages [aloud]', '(what are|show) my [new|unread] messages', 'read my inbox'],
          te: ['[నా] మెసేజ్‌లు చదువు', '[నా] మెసేజ్‌లు చదివి వినిపించు', 'కొత్త మెసేజ్‌లు చదువు', 'messages chaduvu', 'na messages chadivi vinipinchu'],
          hi: ['[मेरे] मैसेज पढ़ो', '[मेरे] मैसेज पढ़कर सुनाओ', 'नए मैसेज पढ़ो', 'messages padho', 'mere message padh ke sunao']
        },
        run: async ({ t, memory }) => {
          const items = await port.unread(limit);
          if (!items.length) return { text: t({ en: 'You have no unread messages.', te: 'మీకు చదవని మెసేజ్‌లు లేవు.', hi: 'आपके कोई अनपढ़े मैसेज नहीं हैं.' }) };
          const lines = items.map(m => {
            const body = m.kind === 'media' ? t({ en: 'sent a photo or file', te: 'ఫోటో లేదా ఫైల్ పంపారు', hi: 'ने फ़ोटो या फ़ाइल भेजी' }) : m.text;
            return t({ en: `From ${m.from.name}: ${body}`, te: `${m.from.name} నుండి: ${body}`, hi: `${m.from.name} से: ${body}` });
          });
          memory.set('messages.lastSender', items[0].from);
          if (options.markReadAfterReading && port.markRead) await port.markRead(items.map(m => m.id));
          const head = t({ en: `${items.length} unread.`, te: `${items.length} చదవని మెసేజ్‌లు.`, hi: `${items.length} अनपढ़े मैसेज.` });
          return { text: `${head} ${lines.join('. ')}.`, data: items.map(m => ({ from: m.from.name, at: m.at })) };
        }
      },
      reply: {
        access: 'sensitive',
        patterns: {
          en: ['reply {message}', 'reply (saying|that|with) {message}', 'reply to (him|her|them) {message}'],
          te: ['{message} అని రిప్లై (ఇవ్వు|పంపు)', 'రిప్లై {message}', '{message} ani reply (ivvu|pampu)'],
          hi: ['जवाब (दो|भेजो) {message}', '{message} (जवाब भेजो|रिप्लाई करो)', 'reply karo {message}']
        },
        run: async ctx => {
          const last = ctx.memory.get('messages.lastSender') as { id: string; name: string } | undefined;
          if (!last) return { text: ctx.t({ en: 'Whom should I reply to? Say “send … to” and the name.', te: 'ఎవరికి రిప్లై ఇవ్వాలి? “… అని <పేరు>కి పంపు” అని చెప్పండి.', hi: 'किसे जवाब दूँ? “<नाम> को … भेजो” कहिए.' }) };
          const message = ctx.slots['message'].trim().slice(0, maxLen);
          return {
            text: ctx.t({ en: `Reply “${message}” to ${last.name}?`, te: `${last.name}కి “${message}” అని రిప్లై ఇవ్వాలా?`, hi: `${last.name} को “${message}” जवाब भेजूँ?` }),
            confirm: { onYes: async () => { await port.send(last.id, message); return { text: ctx.t({ en: `Replied to ${last.name}.`, te: `${last.name}కి రిప్లై ఇచ్చాను.`, hi: `${last.name} को जवाब भेज दिया.` }) }; } }
          };
        }
      },
      send: {
        access: 'sensitive',
        patterns: {
          en: ['send {message} to {name}', '(message|text) {name} (saying|that) {message}', 'tell {name} [that] {message}', 'send a message to {name} (saying|that) {message}'],
          te: ['{name} {message} అని (పంపు|పంపించు|మెసేజ్ పంపు|చెప్పు)', '{name} ki {message} ani (pampu|cheppu|message pampu)'],
          hi: ['{name} को {message} (भेजो|भेज दो|बोलो|बोल दो)', '{name} को मैसेज करो कि {message}', '{name} ko {message} (bhejo|bol do|bolo)']
        },
        run: ctx => confirmSend(ctx, ctx.slots['name'], ctx.slots['message'])
      }
    }
  };
}
