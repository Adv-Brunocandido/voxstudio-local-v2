/// <reference types="vite/client" />

declare module 'onnxruntime-web' {
  export interface OrtTensor {
    readonly data: Float32Array | Int32Array | BigInt64Array | Uint8Array;
    readonly dims: readonly number[];
  }

  export interface OrtInferenceSession {
    run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
    release?: () => Promise<void>;
  }

  export const InferenceSession: {
    create(
      buffer: ArrayBuffer | Uint8Array,
      options?: {
        executionProviders?: readonly string[];
        graphOptimizationLevel?: 'disabled' | 'basic' | 'extended' | 'all';
      }
    ): Promise<OrtInferenceSession>;
  };

  export const Tensor: new (
    type: 'int64' | 'float32' | 'int32' | 'uint8',
    data: BigInt64Array | Float32Array | Int32Array | Uint8Array,
    dims: readonly number[]
  ) => OrtTensor;

  export const env: {
    wasm: {
      wasmPaths?: string | Record<string, string>;
      numThreads?: number;
      simd?: boolean;
    };
  };
}
