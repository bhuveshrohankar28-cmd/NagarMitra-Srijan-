import {
  AudioTranscriptionError,
  GroqAudioTranscriptionService,
  TranscriptionLanguage,
} from '@/features/reporting/infrastructure/GroqAudioTranscriptionService';

export const runtime = 'nodejs';

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const ALLOWED_AUDIO_TYPE = /^audio\/(?:webm|wav|mp4|mpeg|ogg|mp3|aac|x-m4a)(?:;.*)?$/i;

function isTranscriptionLanguage(value: FormDataEntryValue | null): value is TranscriptionLanguage {
  return value === 'en' || value === 'hi' || value === 'mr';
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_BYTES + 64 * 1024) {
    return Response.json({ error: 'Audio file must be 20 MB or smaller.' }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: 'Send a valid multipart audio recording.' }, { status: 400 });
  }

  const audio = formData.get('audio');
  const language = formData.get('language');
  if (!(audio instanceof File)) {
    return Response.json({ error: 'Choose an audio recording to transcribe.' }, { status: 400 });
  }
  if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: 'Audio file must be between 1 byte and 20 MB.' }, { status: 413 });
  }
  if (!ALLOWED_AUDIO_TYPE.test(audio.type)) {
    return Response.json({ error: 'Use a supported audio format such as WebM, WAV, MP4, or OGG.' }, { status: 415 });
  }
  if (!isTranscriptionLanguage(language)) {
    return Response.json({ error: 'Select English, Hindi, or Marathi for transcription.' }, { status: 400 });
  }

  try {
    const transcript = await new GroqAudioTranscriptionService().transcribe(audio, language);
    return Response.json({ transcript });
  } catch (error: unknown) {
    if (error instanceof AudioTranscriptionError) {
      return Response.json({ error: error.message }, { status: error.statusCode });
    }
    return Response.json({ error: 'Voice transcription is temporarily unavailable.' }, { status: 502 });
  }
}
