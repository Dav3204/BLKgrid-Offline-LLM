// whisper.rn does not publish types for its main entry, so the parts the app uses are described here.
declare module 'whisper.rn' {
  export type WhisperContext = {
    transcribe(filePath: string, options?: { language?: string }): { stop: () => Promise<void>; promise: Promise<{ result: string }> };
    release(): Promise<void>;
  };
  export function initWhisper(options: { filePath: string }): Promise<WhisperContext>;
}
