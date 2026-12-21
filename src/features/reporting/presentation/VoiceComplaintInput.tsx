'use client';

import { AlertCircle, Mic, Square, UploadCloud } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Language } from '@/shared/presentation/i18n/translations';

type RecognitionResult = {
  isFinal: boolean;
  0: { transcript: string };
};

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface VoiceComplaintInputProps {
  language: Language;
  onTranscription: (text: string) => void;
}

type VoiceState = 'idle' | 'recording' | 'transcribing';

const SPEECH_LOCALES: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

export function VoiceComplaintInput({ language, onTranscription }: VoiceComplaintInputProps) {
  const [selectedSpeechLanguage, setSelectedSpeechLanguage] = useState<Language | null>(null);
  const speechLanguage = selectedSpeechLanguage || language;
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [waveform, setWaveform] = useState<number[]>(Array.from({ length: 20 }, () => 4));
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const transcriptRef = useRef('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recognitionRef.current?.abort();
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
      void audioContextRef.current?.close();
    };
  }, []);

  const transcribeAudio = async (audio: Blob) => {
    const formData = new FormData();
    const mimeType = audio.type || 'audio/webm';
    const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    formData.append('audio', audio, `civic-report.${extension}`);
    formData.append('language', speechLanguage);

    const response = await fetch('/api/transcribe', { method: 'POST', body: formData });
    const payload = (await response.json()) as { transcript?: string; error?: string };
    if (!response.ok || !payload.transcript) {
      throw new Error(payload.error || 'Voice transcription failed. Please try again.');
    }
    return payload.transcript;
  };

  const cleanupRecording = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close();
    audioContextRef.current = null;
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = null;
    recorderRef.current = null;
    recognitionRef.current = null;
    setWaveform(Array.from({ length: 20 }, () => 4));
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    if (recorderRef.current?.state === 'recording') {
      setVoiceState('transcribing');
      recorderRef.current.stop();
    } else {
      const transcript = transcriptRef.current.trim();
      cleanupRecording();
      setVoiceState('idle');
      if (transcript) onTranscription(transcript);
      else setError('No speech was captured. Try again or upload an audio clip.');
    }
  };

  const startWaveform = (stream: MediaStream) => {
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return;

    const context = new AudioContextConstructor();
    const analyser = context.createAnalyser();
    analyser.fftSize = 64;
    context.createMediaStreamSource(stream).connect(analyser);
    audioContextRef.current = context;
    const values = new Uint8Array(analyser.frequencyBinCount);

    const draw = () => {
      analyser.getByteFrequencyData(values);
      const next = Array.from({ length: 20 }, (_, index) => {
        const bucket = Math.floor(index * values.length / 20);
        return Math.max(4, Math.round((values[bucket] / 255) * 28));
      });
      if (mountedRef.current) setWaveform(next);
      animationFrameRef.current = requestAnimationFrame(draw);
    };
    draw();
  };

  const startRecording = async () => {
    setError(null);
    setInterimTranscript('');
    transcriptRef.current = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported here. Upload an audio clip instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      startWaveform(stream);

      const chunks: BlobPart[] = [];
      let recorder: MediaRecorder | null = null;
      if (typeof MediaRecorder !== 'undefined') {
        const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
          .find((type) => MediaRecorder.isTypeSupported(type));
        recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onstop = async () => {
          await new Promise((resolve) => setTimeout(resolve, 250));
          try {
            const transcript = transcriptRef.current.trim();
            if (transcript) {
              if (mountedRef.current) {
                onTranscription(transcript);
                setError(null);
              }
            } else {
              const audio = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' });
              const fallbackTranscript = await transcribeAudio(audio);
              if (mountedRef.current) {
                onTranscription(fallbackTranscript);
                setError(null);
              }
            }
          } catch (transcriptionError: unknown) {
            if (mountedRef.current) {
              setError(
                transcriptionError instanceof Error
                  ? transcriptionError.message
                  : 'Voice transcription failed. Please try again.'
              );
            }
          } finally {
            cleanupRecording();
            if (mountedRef.current) {
              setVoiceState('idle');
              setInterimTranscript('');
            }
          }
        };
        recorder.start(250);
        recorderRef.current = recorder;
      }

      const recognitionWindow = window as SpeechRecognitionWindow;
      const Recognition = recognitionWindow.SpeechRecognition || recognitionWindow.webkitSpeechRecognition;
      if (Recognition) {
        const recognition = new Recognition();
        recognition.lang = SPEECH_LOCALES[speechLanguage];
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event) => {
          let finalText = transcriptRef.current;
          let interimText = '';
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            const result = event.results[index];
            const text = result[0]?.transcript?.trim() || '';
            if (result.isFinal) finalText = `${finalText} ${text}`.trim();
            else interimText = `${interimText} ${text}`.trim();
          }
          transcriptRef.current = finalText;
          if (mountedRef.current) setInterimTranscript([finalText, interimText].filter(Boolean).join(' '));
        };
        recognition.onerror = (event) => {
          if (event.error !== 'no-speech' && mountedRef.current) {
            setError('Browser speech recognition was unavailable; the recording will use server transcription.');
          }
        };
        recognitionRef.current = recognition;
        recognition.start();
      }

      setVoiceState('recording');
      if (!recorder) {
        setError('Browser audio recording is unavailable. Speech recognition can still be used; upload a clip for server fallback.');
      }
    } catch {
      recognitionRef.current?.abort();
      const activeRecorder = recorderRef.current;
      if (activeRecorder?.state === 'recording') {
        setVoiceState('transcribing');
        activeRecorder.stop();
        setError('Browser speech recognition was unavailable; using server transcription for this recording.');
      } else {
        cleanupRecording();
        setError('Microphone access was denied or unavailable. Check browser permissions or upload an audio clip.');
      }
    }
  };

  const transcribeAudioFile = async (file: File) => {
    setError(null);
    if (!file.type.startsWith('audio/')) {
      setError('Choose an audio file to transcribe.');
      return;
    }
    if (file.size === 0 || file.size > 20 * 1024 * 1024) {
      setError('Audio file must be 20 MB or smaller.');
      return;
    }

    setVoiceState('transcribing');
    try {
      const transcript = await transcribeAudio(file);
      onTranscription(transcript);
    } catch (transcriptionError: unknown) {
      setError(
        transcriptionError instanceof Error
          ? transcriptionError.message
          : 'Voice transcription failed. Please try again.'
      );
    } finally {
      setVoiceState('idle');
    }
  };

  return (
    <section className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-teal-950">Speak Complaint (Marathi / Hindi / English)</h2>
          <p className="mt-1 text-xs text-teal-900/75">
            Live browser speech-to-text with secure Groq Whisper fallback when needed.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          Speech language
          <select
            value={speechLanguage}
            onChange={(event) => setSelectedSpeechLanguage(event.target.value as Language)}
            disabled={voiceState !== 'idle'}
            className="rounded-lg border border-teal-200 bg-white px-2.5 py-2"
          >
            <option value="mr">Marathi</option>
            <option value="hi">Hindi</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={voiceState === 'recording' ? stopRecording : startRecording}
          disabled={voiceState === 'transcribing'}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white transition disabled:cursor-wait disabled:opacity-70 ${
            voiceState === 'recording' ? 'bg-rose-700 hover:bg-rose-800' : 'bg-teal-700 hover:bg-teal-800'
          }`}
        >
          {voiceState === 'recording' ? <Square className="size-4" /> : <Mic className="size-4" />}
          {voiceState === 'recording'
            ? 'Stop recording'
            : voiceState === 'transcribing'
              ? 'Transcribing…'
              : 'Start speaking'}
        </button>

        <div
          className="flex h-8 items-center gap-0.5"
          role="img"
          aria-label={voiceState === 'recording' ? 'Live microphone waveform' : 'Microphone waveform idle'}
        >
          {waveform.map((height, index) => (
            <span
              key={index}
              className={`w-1 rounded-full transition-[height] duration-75 ${
                voiceState === 'recording' ? 'bg-teal-700' : 'bg-teal-300'
              }`}
              style={{ height: `${height}px` }}
            />
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-teal-800 underline underline-offset-2">
          <UploadCloud className="size-4" />
          Upload audio clip
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            disabled={voiceState !== 'idle'}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void transcribeAudioFile(file);
              event.currentTarget.value = '';
            }}
          />
        </label>
      </div>

      {interimTranscript && (
        <p aria-live="polite" className="mt-3 rounded-xl bg-white/80 p-3 text-xs leading-5 text-slate-700">
          {interimTranscript}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-xs font-semibold text-rose-800">
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </section>
  );
}
