export type TranscriptionLanguage = 'en' | 'hi' | 'mr';

export class AudioTranscriptionError extends Error {
  constructor(
    message: string,
    readonly statusCode: number
  ) {
    super(message);
    this.name = 'AudioTranscriptionError';
  }
}

export class GroqAudioTranscriptionService {
  constructor(
    private readonly apiKey = process.env.GROQ_API_KEY || '',
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 45_000
  ) {}

  async transcribe(audio: File, language: TranscriptionLanguage): Promise<string> {
    if (!this.apiKey || this.apiKey === 'mock-ai-key' || this.apiKey === 'invalid-key') {
      throw new AudioTranscriptionError('Voice transcription is not configured on the server.', 503);
    }

    const formData = new FormData();
    formData.append('file', audio, audio.name || 'civic-report.webm');
    formData.append('model', 'whisper-large-v3');
    formData.append('language', language);
    formData.append('response_format', 'json');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetcher('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AudioTranscriptionError(
          'The voice transcription provider could not process this recording.',
          response.status === 429 ? 503 : 502
        );
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new AudioTranscriptionError('The voice transcription provider returned an invalid response.', 502);
      }

      const transcript =
        typeof payload === 'object' && payload !== null && 'text' in payload &&
        typeof payload.text === 'string'
          ? payload.text.trim()
          : '';

      if (!transcript) {
        throw new AudioTranscriptionError('No speech was detected in the recording.', 422);
      }
      if (transcript.length > 2000) {
        throw new AudioTranscriptionError('The transcript is over 2,000 characters. Please record a shorter report.', 422);
      }
      return transcript;
    } catch (error: unknown) {
      if (error instanceof AudioTranscriptionError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new AudioTranscriptionError('Voice transcription timed out. Please try again.', 504);
      }
      throw new AudioTranscriptionError('Voice transcription is temporarily unavailable.', 502);
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
