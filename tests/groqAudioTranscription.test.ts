import { describe, expect, it, vi } from 'vitest';
import {
  GroqAudioTranscriptionService,
} from '@/features/reporting/infrastructure/GroqAudioTranscriptionService';

describe('Groq complaint audio transcription', () => {
  const audio = new File([new Uint8Array([1, 2, 3])], 'complaint.webm', {
    type: 'audio/webm',
  });

  it('uses the configured Whisper model and selected language', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ text: 'Ward 12, Rajapeth mein kachra nahi uthaya.' })
    );
    const service = new GroqAudioTranscriptionService('test-key', fetcher);

    await expect(service.transcribe(audio, 'hi')).resolves.toBe(
      'Ward 12, Rajapeth mein kachra nahi uthaya.'
    );
    const request = fetcher.mock.calls[0][1];
    const body = request?.body as FormData;
    expect(body.get('model')).toBe('whisper-large-v3');
    expect(body.get('language')).toBe('hi');
    expect(request?.headers).toEqual({ Authorization: 'Bearer test-key' });
  });

  it('returns an actionable error when the server key is missing', async () => {
    const service = new GroqAudioTranscriptionService('', vi.fn<typeof fetch>());

    await expect(service.transcribe(audio, 'mr')).rejects.toMatchObject({
      statusCode: 503,
      message: 'Voice transcription is not configured on the server.',
    });
  });

  it('does not expose provider response details when transcription fails', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('private provider details', { status: 401 })
    );
    const service = new GroqAudioTranscriptionService('test-key', fetcher);

    await expect(service.transcribe(audio, 'en')).rejects.toMatchObject({
      statusCode: 502,
      message: 'The voice transcription provider could not process this recording.',
    });
  });
});
