import { VISION_API_KEY } from '../config/vision-config';

const SPEECH_API_URL = 'https://speech.googleapis.com/v1/speech:recognize';

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private mimeType: string = 'audio/webm';

  async startRecording(): Promise<void> {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone recording is not supported in this browser.');
      }

      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supported = pickSupportedMimeType();
      this.mimeType = supported || 'audio/webm';

      this.mediaRecorder = supported
        ? new MediaRecorder(this.stream, { mimeType: supported })
        : new MediaRecorder(this.stream);

      this.audioChunks = [];
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.start();
    } catch (error) {
      this.stream?.getTracks().forEach((track) => track.stop());
      this.stream = null;
      this.mediaRecorder = null;
      console.error('Error starting recording:', error);
      throw new Error('Failed to start recording. Please allow microphone access.');
    }
  }

  async stopRecording(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('No recording in progress'));
        return;
      }

      const recorder = this.mediaRecorder;
      recorder.onstop = async () => {
        try {
          const blobType = recorder.mimeType || this.mimeType || 'audio/webm';
          const audioBlob = new Blob(this.audioChunks, { type: blobType });
          const dataUrl = await blobToDataURL(audioBlob);
          this.stream?.getTracks().forEach((track) => track.stop());
          this.stream = null;
          this.mediaRecorder = null;
          resolve(dataUrl);
        } catch (error) {
          this.stream?.getTracks().forEach((track) => track.stop());
          this.stream = null;
          this.mediaRecorder = null;
          reject(error);
        }
      };

      recorder.stop();
    });
  }

  isRecording(): boolean {
    return this.mediaRecorder?.state === 'recording';
  }

  cancelRecording(): void {
    try {
      if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
        this.mediaRecorder.stop();
      }
    } catch {
      // Ignore stop error on teardown
    }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.mediaRecorder = null;
    this.audioChunks = [];
  }
}

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function transcribeAudio(audioDataUrl: string): Promise<string> {
  try {
    const base64Audio = audioDataUrl.split(',')[1];
    if (!base64Audio) {
      throw new Error('Invalid audio data URL');
    }

    const requestBody = {
      config: {
        encoding: 'WEBM_OPUS',
        sampleRateHertz: 48000,
        languageCode: 'en-US',
        alternativeLanguageCodes: [
          'es-ES', 'fr-FR', 'de-DE', 'it-IT', 'pt-BR',
          'zh-CN', 'ja-JP', 'ko-KR', 'ar-SA', 'hi-IN',
          'ru-RU', 'nl-NL', 'pl-PL', 'tr-TR', 'vi-VN',
        ],
        enableAutomaticPunctuation: true,
      },
      audio: {
        content: base64Audio,
      },
    };

    const response = await fetch(`${SPEECH_API_URL}?key=${VISION_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      return '';
    }

    const data = await response.json();
    const transcription = data.results
      ?.map((result: any) => result.alternatives[0]?.transcript)
      .join(' ')
      .trim();

    return transcription || '';
  } catch (error) {
    console.warn('Audio transcription unavailable:', error);
    return '';
  }
}
