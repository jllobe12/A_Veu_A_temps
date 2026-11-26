import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;

type AsrPipeline = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{ text?: string } | Array<{ text?: string }>>;

let transcriber: AsrPipeline | null = null;
let loadedModelId: string | null = null;
let loadingPromise: Promise<AsrPipeline> | null = null;

async function detectWebGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    }).gpu;
    if (!gpu) return false;
    const adapter = await gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

const HALLUCINATION_PATTERNS = [
  /^subt[ií]tulos/i,
  /^gracias por ver/i,
  /^suscr[ií]bete/i,
  /^thank you for watching/i,
  /^thanks for watching/i,
  /^please subscribe/i,
  /^\[.*\]$/,
  /^\(.*\)$/,
  /^[.\s,!?…♪♫]+$/,
];

function isNoiseOrHallucination(text: string): boolean {
  const clean = text.trim();
  if (!clean || clean.length < 2) return true;
  return HALLUCINATION_PATTERNS.some((re) => re.test(clean));
}

function mapLanguageCode(code: string): string | undefined {
  if (code === "es-ES") return "spanish";
  if (code === "ca-ES") return "catalan";
  if (code === "en-US") return "english";
  if (code === "fr-FR") return "french";
  return undefined;
}

async function ensureModelLoaded(): Promise<AsrPipeline> {
  if (transcriber) return transcriber;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const hasWebGpu = await detectWebGpu();
    const modelId = hasWebGpu
      ? "onnx-community/whisper-small"
      : "onnx-community/whisper-base";

    self.postMessage({
      type: "status",
      status: "loading",
      backend: hasWebGpu ? "webgpu" : "wasm",
      modelId,
    });

    const fileProgress = new Map<string, number>();

    const pipe = await pipeline("automatic-speech-recognition", modelId, {
      device: hasWebGpu ? "webgpu" : "wasm",
      dtype: hasWebGpu
        ? {
            encoder_model: "fp32",
            decoder_model_merged: "q4",
          }
        : "q8",
      progress_callback: (info: {
        status?: string;
        file?: string;
        progress?: number;
      }) => {
        if (info.status === "progress" && info.file && typeof info.progress === "number") {
          fileProgress.set(info.file, info.progress);
          const vals = Array.from(fileProgress.values());
          const avg = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
          self.postMessage({
            type: "progress",
            progress: Math.round(avg),
            file: info.file,
          });
        }
      },
    });

    transcriber = pipe as unknown as AsrPipeline;
    loadedModelId = modelId;
    self.postMessage({
      type: "status",
      status: "ready",
      backend: hasWebGpu ? "webgpu" : "wasm",
      modelId,
    });
    return transcriber;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

let queue: Promise<void> = Promise.resolve();

self.addEventListener("message", (event: MessageEvent) => {
  const data = event.data as
    | { type: "load" }
    | { type: "transcribe"; id: string; audio: Float32Array; language: string };

  if (data.type === "load") {
    void ensureModelLoaded().catch((err) => {
      self.postMessage({
        type: "error",
        message:
          err instanceof Error
            ? `No s'ha pogut carregar Whisper IA local: ${err.message}`
            : "No s'ha pogut carregar Whisper IA local.",
      });
    });
    return;
  }

  if (data.type === "transcribe") {
    queue = queue
      .then(async () => {
        const model = await ensureModelLoaded();
        const lang = mapLanguageCode(data.language);
        const result = await model(data.audio, {
          ...(lang ? { language: lang } : {}),
          task: "transcribe",
          chunk_length_s: 30,
          stride_length_s: 5,
          return_timestamps: false,
        });
        const rawText = Array.isArray(result)
          ? result.map((r) => r.text ?? "").join(" ")
          : result?.text ?? "";
        const cleaned = rawText.trim();
        if (!isNoiseOrHallucination(cleaned)) {
          self.postMessage({
            type: "transcript",
            id: data.id,
            text: cleaned,
            modelId: loadedModelId,
          });
        }
      })
      .catch((err) => {
        self.postMessage({
          type: "error",
          message:
            err instanceof Error
              ? `Error en la transcripció local: ${err.message}`
              : "Error en la transcripció local.",
        });
      });
  }
});
