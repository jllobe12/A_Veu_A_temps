export interface AudioCaptureController {
  stop: () => Promise<void>;
  flushNow: () => void;
}

const WORKLET_SOURCE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const copy = new Float32Array(input[0].length);
      copy.set(input[0]);
      this.port.postMessage(copy, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

function downsampleTo16k(
  samples: Float32Array,
  inputSampleRate: number
): Float32Array {
  if (inputSampleRate === 16000) return samples;
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += samples[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : samples[start] ?? 0;
  }
  return result;
}

function computeRms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / Math.max(1, samples.length));
}

function concatFloat32(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function float32ToWavBase64(
  samples: Float32Array,
  sampleRate = 16000
): string {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

interface VadFrame {
  samples: Float32Array;
  rms: number;
}

export async function startMicrophoneCapture(options: {
  deviceId?: string;
  maxUtteranceFrames?: number;
  pauseFrames?: number;
  onLevel: (level: number) => void;
  onUtteranceFloat32?: (audio16k: Float32Array) => void;
  onSpeechStateChange?: (isSpeaking: boolean) => void;
}): Promise<AudioCaptureController> {
  const constraints: MediaStreamConstraints = {
    audio: {
      deviceId: options.deviceId ? { exact: options.deviceId } : undefined,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  };

  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  const audioCtx = new AudioContext({ sampleRate: 16000 });
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const source = audioCtx.createMediaStreamSource(stream);
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;

  let buffered16k: number[] = [];
  const FRAME_SIZE = 1600; // 100ms at 16kHz
  const SPEECH_THRESHOLD = 0.011;
  const MIN_PEAK_RMS = 0.015;

  let preRoll: VadFrame[] = [];
  let activeFrames: VadFrame[] = [];
  let isSpeaking = false;
  let silenceFrames = 0;
  let peakRms = 0;

  const setSpeaking = (next: boolean) => {
    if (isSpeaking !== next) {
      isSpeaking = next;
      options.onSpeechStateChange?.(next);
    }
  };

  const emitFrames = (frames: VadFrame[]) => {
    if (!options.onUtteranceFloat32 || frames.length < 4) return;
    const combined = concatFloat32(frames.map((f) => f.samples));
    options.onUtteranceFloat32(combined);
  };

  const maxFrames = options.maxUtteranceFrames ?? 38;
  const pauseLimit = options.pauseFrames ?? 6;

  const process100msFrame = (samples: Float32Array) => {
    const rms = computeRms(samples);
    if (!options.onUtteranceFloat32) return;

    const frame: VadFrame = { samples, rms };
    if (!isSpeaking) {
      if (rms >= SPEECH_THRESHOLD) {
        setSpeaking(true);
        activeFrames = [...preRoll, frame];
        preRoll = [];
        silenceFrames = 0;
        peakRms = rms;
      } else {
        preRoll.push(frame);
        if (preRoll.length > 3) preRoll.shift();
      }
      return;
    }

    activeFrames.push(frame);
    if (rms > peakRms) peakRms = rms;

    if (rms < SPEECH_THRESHOLD) {
      silenceFrames += 1;
    } else {
      silenceFrames = 0;
    }

    if (silenceFrames >= pauseLimit && activeFrames.length >= 7) {
      if (peakRms >= MIN_PEAK_RMS) {
        emitFrames(activeFrames);
      }
      activeFrames = [];
      preRoll = [];
      silenceFrames = 0;
      peakRms = 0;
      setSpeaking(false);
      return;
    }

    if (activeFrames.length >= maxFrames) {
      let splitIdx = activeFrames.length - 1;
      let minDip = Number.POSITIVE_INFINITY;
      const startIdx = Math.max(20, activeFrames.length - 11);
      for (let i = startIdx; i < activeFrames.length - 1; i++) {
        if (activeFrames[i].rms < minDip) {
          minDip = activeFrames[i].rms;
          splitIdx = i;
        }
      }
      const toEmit = activeFrames.slice(0, splitIdx + 1);
      const remaining = activeFrames.slice(splitIdx + 1);
      if (peakRms >= MIN_PEAK_RMS) {
        emitFrames(toEmit);
      }
      activeFrames = remaining;
      silenceFrames = 0;
      peakRms = remaining.reduce((acc, f) => Math.max(acc, f.rms), 0);
    }
  };

  const handleFloatSamples = (raw: Float32Array) => {
    const rawRms = computeRms(raw);
    options.onLevel(Math.min(1, rawRms * 3.5));
    if (!options.onUtteranceFloat32) return;

    const resampled = downsampleTo16k(raw, audioCtx.sampleRate);
    for (let i = 0; i < resampled.length; i++) {
      buffered16k.push(resampled[i]);
    }
    while (buffered16k.length >= FRAME_SIZE) {
      const slice = new Float32Array(buffered16k.splice(0, FRAME_SIZE));
      process100msFrame(slice);
    }
  };

  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let blobUrl: string | null = null;

  try {
    if (audioCtx.audioWorklet) {
      const blob = new Blob([WORKLET_SOURCE], { type: "application/javascript" });
      blobUrl = URL.createObjectURL(blob);
      await audioCtx.audioWorklet.addModule(blobUrl);
      workletNode = new AudioWorkletNode(audioCtx, "pcm-capture-processor");
      workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
        handleFloatSamples(event.data);
      };
      source.connect(workletNode);
      workletNode.connect(silentGain);
      silentGain.connect(audioCtx.destination);
    } else {
      throw new Error("AudioWorklet unavailable");
    }
  } catch {
    scriptNode = audioCtx.createScriptProcessor(2048, 1, 1);
    scriptNode.onaudioprocess = (e) => {
      handleFloatSamples(e.inputBuffer.getChannelData(0));
    };
    source.connect(scriptNode);
    scriptNode.connect(silentGain);
    silentGain.connect(audioCtx.destination);
  }

  return {
    flushNow: () => {
      if (options.onUtteranceFloat32 && activeFrames.length >= 3) {
        emitFrames(activeFrames);
      }
      activeFrames = [];
      preRoll = [];
      silenceFrames = 0;
      peakRms = 0;
      setSpeaking(false);
    },
    stop: async () => {
      if (options.onUtteranceFloat32 && isSpeaking && activeFrames.length >= 4 && peakRms >= MIN_PEAK_RMS) {
        emitFrames(activeFrames);
      }
      buffered16k = [];
      activeFrames = [];
      preRoll = [];
      setSpeaking(false);
      options.onLevel(0);
      try {
        workletNode?.disconnect();
        scriptNode?.disconnect();
        source.disconnect();
        silentGain.disconnect();
      } catch {
        // ignore
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
      stream.getTracks().forEach((track) => track.stop());
      if (audioCtx.state !== "closed") {
        await audioCtx.close();
      }
    },
  };
}
