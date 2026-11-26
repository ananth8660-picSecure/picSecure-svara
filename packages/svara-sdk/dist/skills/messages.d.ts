import type { Skill } from '../types.js';
/**
 * What a messaging app (e.g. PicSecure) gives Svara. The host implements these with its own services, so messages are
 * decrypted by the host's E2EE layer, only for the signed-in user, and Svara never touches keys or the database.
 */
export interface MessagesPort {
    /** Newest-first unread messages, already decrypted for the signed-in user. `from.id` must be accepted by send(). */
    unread(limit: number): Promise<{
        id: string;
        from: {
            id: string;
            name: string;
        };
        text: string;
        at: number;
        kind?: 'text' | 'media';
    }[]>;
    /** Contacts of the signed-in user whose name matches (host decides matching; Svara ranks the result). */
    findContacts(name: string): Promise<{
        id: string;
        name: string;
    }[]>;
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
export declare function messagesSkill(port: MessagesPort, options?: MessagesSkillOptions): Skill;
