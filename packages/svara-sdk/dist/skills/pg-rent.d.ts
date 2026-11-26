import type { Skill } from '../types.js';
/**
 * What a PG/hostel app gives Svara. The host's API must already restrict results to properties the signed-in user
 * owns or manages (server-side); Svara only formats what it is given.
 */
export interface RentDue {
    residentId: string;
    name: string;
    room?: string;
    amountDue: number;
    dueDate?: string;
}
export interface RentPaid {
    residentId: string;
    name: string;
    room?: string;
    amountPaid: number;
    paidOn?: string;
}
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
    remind(residentId: string): Promise<{
        sent: boolean;
    }>;
    /** Residents who have paid this cycle. Optional: without it, "has everyone paid?" answers from unpaid() alone. */
    paid?(): Promise<RentPaid[]>;
    /** Show a rent list inside the host app (read-only view or an unsaved draft the user can edit, export or share). */
    showList?(list: {
        kind: 'unpaid' | 'paid' | 'all';
        unpaid: RentDue[];
        paid: RentPaid[];
    }): Promise<{
        shown: boolean;
    }>;
    /**
     * Open the host app's "record rent payment" screen, prefilled when a resident is known. The host must NOT save
     * anything here: the user adds the receipt/attachment and taps Save themselves.
     */
    openPayment?(residentId?: string): Promise<{
        opened: boolean;
    }>;
}
export interface RentSkillOptions {
    currency?: string; /** Residents named per spoken answer. Default 5. */
    speakLimit?: number;
}
export declare function pgRentSkill(port: RentPort, options?: RentSkillOptions): Skill;
