import type { WakeStatus } from './definitions.js';
type Sensitivity = 'low' | 'normal' | 'high';
export declare class WebWake {
    private readonly emit;
    private mic;
    private store;
    private enrollment;
    private capture;
    private live;
    private error;
    constructor(emit: (event: string, data: object) => void);
    static supported(): boolean;
    private check;
    /** One microphone for both setup takes and live listening. */
    private ensureMic;
    private releaseMic;
    private level;
    private onFrame;
    /** One phrase: speech framed by background, or [] after 6 s of nothing. */
    private phrase;
    status(userKey?: string): Promise<WakeStatus>;
    private emitStatus;
    startEnrollment(o: {
        userKey?: string;
        language?: string;
    }): Promise<{
        required: number;
        collected: number;
    }>;
    recordSample(): Promise<{
        reason?: string | undefined;
        accepted: boolean;
        collected: number;
        required: number;
    }>;
    finishEnrollment(): Promise<{
        enrolled: boolean;
        reason: string;
        collected: number;
        required: number;
        quality?: undefined;
        relaxed?: undefined;
    } | {
        enrolled: boolean;
        quality: number;
        relaxed: boolean;
        reason?: undefined;
        collected?: undefined;
        required?: undefined;
    }>;
    cancelEnrollment(): void;
    start(o: {
        userKey?: string;
        sensitivity?: Sensitivity;
    }): Promise<WakeStatus>;
    stop(o: {
        userKey?: string;
    }): Promise<WakeStatus>;
    delete(o: {
        userKey?: string;
    }): Promise<{
        deleted: boolean;
    }>;
}
export {};
