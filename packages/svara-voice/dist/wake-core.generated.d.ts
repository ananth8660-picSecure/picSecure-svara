declare function melSpectrogram(pcm: any): Float32Array<ArrayBuffer>[];
declare function prepare(input: any): {
    mel: any[];
    noise: Float32Array<ArrayBuffer>;
} | null;
declare function calibrateWake(templates: any): {
    threshold: number;
    maxDistance: number;
    outlierIndex: number | null;
};
/** Port of WakeMatcher.select: the most consistent `need` takes plus any take that agrees with them; relaxed on the final take. */
declare function selectWake(templates: any, need: any, finalTake: any): {
    indices: any;
    threshold: number;
    maxDistance: number;
    relaxed: boolean;
} | null;
declare class WakeSegmenter {
    constructor({ preRollMs, maxSpeechMs, minSpeechMs, endSilenceMs, rescanMs, minSpeechRms }?: {
        preRollMs?: number | undefined;
        maxSpeechMs?: number | undefined;
        minSpeechMs?: number | undefined;
        endSilenceMs?: number | undefined;
        rescanMs?: number | undefined;
        minSpeechRms?: number | undefined;
    });
    feed(frame: any): Int16Array<any> | null;
    reset(): void;
    window(): Int16Array<any>;
}
export declare const wakeCore: {
    SAMPLE_RATE: number;
    FRAME_SAMPLES: number;
    WM: {
        BANDS: number;
        CEPS: number;
        WIN: number;
        HOP: number;
        NFFT: number;
        NOISE_FRAMES: number;
        SPEECH_SNR: number;
        MIN_SPEECH_FRAMES: number;
        MIN_THRESHOLD: number;
        MAX_THRESHOLD: number;
        OUTLIER_DISTANCE: number;
        RELAXED_DISTANCE: number;
        RELAXED_MAX_THRESHOLD: number;
    };
    SENSITIVITY: {
        low: number;
        normal: number;
        high: number;
    };
    melSpectrogram: typeof melSpectrogram;
    prepare: typeof prepare;
    distance: (template: any, query: any) => number;
    bestDistance: (templates: any, query: any) => number;
    matches: (templates: any, query: any, threshold: any, sensitivity?: string) => boolean;
    calibrate: typeof calibrateWake;
    select: typeof selectWake;
    WakeSegmenter: typeof WakeSegmenter;
};
export {};
