// Utility to convert Float32Array from Web Audio ScriptProcessor to 16kHz Int16 PCM Base64
export function pcmFloat32To16kHzBase64(inputData: Float32Array, inputSampleRate: number): string {
  // Simple resampling to 16000 Hz if necessary
  let samples: Float32Array;
  if (inputSampleRate !== 16000) {
    const ratio = inputSampleRate / 16000;
    const newLength = Math.round(inputData.length / ratio);
    samples = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const origIndex = Math.round(i * ratio);
      samples[i] = inputData[origIndex] || 0;
    }
  } else {
    samples = inputData;
  }

  // Convert Float32 (-1.0 to 1.0) to Int16 (-32768 to 32767)
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); // Little-endian
  }

  // Convert ArrayBuffer to Base64
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Utility to play raw 24kHz Int16 PCM Base64 audio chunk from the voice service
export class PCMPlayer {
  private audioCtx: AudioContext | null = null;
  private nextStartTime = 0;

  constructor(private sampleRate: number = 24000) {}

  public init() {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioCtxClass({ sampleRate: this.sampleRate });
      this.nextStartTime = this.audioCtx.currentTime;
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  playChunk(base64Data: string) {
    this.init();
    if (!this.audioCtx) return;

    try {
      const binary = atob(base64Data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      // Convert Int16 little-endian bytes to Float32Array
      const int16View = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 2));
      const float32Array = new Float32Array(int16View.length);
      for (let i = 0; i < int16View.length; i++) {
        float32Array[i] = int16View[i] / (int16View[i] < 0 ? 32768 : 32767);
      }

      // Create AudioBuffer
      const audioBuffer = this.audioCtx.createBuffer(1, float32Array.length, this.sampleRate);
      audioBuffer.getChannelData(0).set(float32Array);

      const source = this.audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioCtx.destination);

      const currentTime = this.audioCtx.currentTime;
      if (this.nextStartTime < currentTime) {
        this.nextStartTime = currentTime;
      }

      source.start(this.nextStartTime);
      this.nextStartTime += audioBuffer.duration;
    } catch (e) {
      console.error('PCM Player chunk error:', e);
    }
  }

  stop() {
    if (this.audioCtx) {
      try {
        if (this.audioCtx.state !== 'closed') {
          this.audioCtx.close().catch(() => {});
        }
      } catch (e) {}
      this.audioCtx = null;
    }
    this.nextStartTime = 0;
  }
}
