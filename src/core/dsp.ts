/**
 * Pure TypeScript audio DSP for universal pitch shifting and time-stretching (WSOLA)
 * so every TTS provider supports both pitch (semitones) and speed cleanly client-side.
 */

export interface ProsodyDspOptions {
  readonly tempo: number;
  readonly semitones: number;
}

/**
 * Resamples a mono Float32Array by `ratio` (srcStep = ratio).
 * `ratio > 1` compresses duration and raises pitch by `ratio`.
 */
export function resampleLinear(samples: Float32Array, ratio: number): Float32Array {
  if (samples.length === 0 || !Number.isFinite(ratio) || ratio <= 0) {
    return samples;
  }
  if (Math.abs(ratio - 1) < 1e-4) {
    return new Float32Array(samples);
  }

  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLength);
  const lastIdx = samples.length - 1;

  for (let i = 0; i < outLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = samples[Math.min(idx, lastIdx)] ?? 0;
    const s1 = samples[Math.min(idx + 1, lastIdx)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/**
 * Pitch-preserving WSOLA (Waveform Similarity Overlap-Add) time-stretching.
 * `tempo > 1` makes speech faster (shorter); `tempo < 1` makes speech slower (longer).
 */
export function timeStretchWsola(
  samples: Float32Array,
  sampleRate: number,
  tempo: number
): Float32Array {
  if (samples.length === 0 || sampleRate <= 0) {
    return samples;
  }
  const safeTempo = Math.max(0.5, Math.min(2.0, Number.isFinite(tempo) ? tempo : 1.0));
  if (Math.abs(safeTempo - 1) < 0.01) {
    return new Float32Array(samples);
  }

  // 24 ms even window gives exact COLA at 50% overlap with periodic Hann window
  let winLen = Math.max(64, Math.round(sampleRate * 0.024));
  if (winLen % 2 !== 0) winLen += 1;
  if (samples.length <= winLen * 2) {
    return new Float32Array(samples);
  }

  const hopOut = winLen / 2;
  const searchRadius = Math.max(12, Math.round(sampleRate * 0.0045));

  const hann = new Float32Array(winLen);
  for (let i = 0; i < winLen; i += 1) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / winLen));
  }

  const expectedOutLen = Math.max(winLen, Math.round(samples.length / safeTempo));
  const out = new Float32Array(expectedOutLen + winLen);
  const norm = new Float32Array(expectedOutLen + winLen);

  // Copy first window untouched
  for (let i = 0; i < winLen; i += 1) {
    const w = hann[i] ?? 0;
    out[i] = (samples[i] ?? 0) * w;
    norm[i] = w;
  }

  let naturalRefStart = hopOut;
  let outCursor = hopOut;
  let frameIndex = 1;

  while (outCursor + winLen <= expectedOutLen + winLen / 2) {
    const targetIn = Math.round(frameIndex * hopOut * safeTempo);
    if (targetIn + winLen >= samples.length) {
      break;
    }

    // Find offset near targetIn whose first half best correlates with the natural continuation
    const minOff = Math.max(0, targetIn - searchRadius);
    const maxOff = Math.min(samples.length - winLen, targetIn + searchRadius);

    let bestOff = Math.max(minOff, Math.min(maxOff, targetIn));
    if (naturalRefStart + hopOut <= samples.length) {
      let bestScore = -Infinity;
      const compareLen = hopOut;

      for (let cand = minOff; cand <= maxOff; cand += 1) {
        let dot = 0;
        let energyCand = 1e-9;
        let energyRef = 1e-9;
        // Stride 4 cuts correlation work ~2x further while keeping pitch-period lock
        for (let k = 0; k < compareLen; k += 4) {
          const a = samples[cand + k] ?? 0;
          const b = samples[naturalRefStart + k] ?? 0;
          dot += a * b;
          energyCand += a * a;
          energyRef += b * b;
        }
        const score = dot / Math.sqrt(energyCand * energyRef);
        if (score > bestScore) {
          bestScore = score;
          bestOff = cand;
        }
      }
    }

    for (let i = 0; i < winLen; i += 1) {
      const w = hann[i] ?? 0;
      const s = samples[bestOff + i] ?? 0;
      out[outCursor + i] = (out[outCursor + i] ?? 0) + s * w;
      norm[outCursor + i] = (norm[outCursor + i] ?? 0) + w;
    }

    naturalRefStart = bestOff + hopOut;
    outCursor += hopOut;
    frameIndex += 1;
  }

  const finalLen = Math.min(expectedOutLen, outCursor + hopOut);
  const result = new Float32Array(finalLen);
  for (let i = 0; i < finalLen; i += 1) {
    const n = norm[i] ?? 0;
    result[i] = n > 1e-4 ? (out[i] ?? 0) / n : 0;
  }
  return result;
}

/**
 * Shifts pitch by `semitones` (-12 to +12) while preserving original duration
 * via WSOLA time-stretch + linear resampling.
 */
export function changePitchSemitones(
  samples: Float32Array,
  sampleRate: number,
  semitones: number
): Float32Array {
  const clamped = Math.max(-12, Math.min(12, Number.isFinite(semitones) ? semitones : 0));
  if (samples.length === 0 || Math.abs(clamped) < 0.05) {
    return new Float32Array(samples);
  }
  const pitchFactor = Math.pow(2, clamped / 12);
  // Pre-stretch by 1 / pitchFactor (note: when pitchFactor > 1, we need MORE samples before resampling compresses them by pitchFactor)
  // Wait: timeStretchWsola(tempo) produces length / tempo. So tempo = 1 / pitchFactor gives length * pitchFactor!
  // Then resampleLinear(ratio = pitchFactor) gives (length * pitchFactor) / pitchFactor = original length, while scaling frequencies by pitchFactor.
  const stretched = timeStretchWsola(samples, sampleRate, 1 / pitchFactor);
  return resampleLinear(stretched, pitchFactor);
}

/**
 * Applies both tempo and pitch changes to mono audio samples.
 * Identity fast-path returns a copy when tempo ≈ 1 and semitones ≈ 0.
 */
export function applyProsodyDsp(
  samples: Float32Array,
  sampleRate: number,
  options: ProsodyDspOptions
): Float32Array {
  const safeTempo = Math.max(0.5, Math.min(2.0, Number.isFinite(options.tempo) ? options.tempo : 1.0));
  const safeSemitones = Math.max(-12, Math.min(12, Number.isFinite(options.semitones) ? options.semitones : 0));

  const needsTempo = Math.abs(safeTempo - 1) >= 0.01;
  const needsPitch = Math.abs(safeSemitones) >= 0.05;

  if (!needsTempo && !needsPitch) {
    return new Float32Array(samples);
  }

  let current = samples;
  if (needsPitch) {
    const pitchFactor = Math.pow(2, safeSemitones / 12);
    // Combine tempo and pitch into one WSOLA pass, then resample for pitch:
    // combinedTempo = safeTempo / pitchFactor -> stretchedLen = L * pitchFactor / safeTempo
    // resampled(pitchFactor) -> finalLen = L / safeTempo, freq scaled by pitchFactor!
    const combinedTempo = Math.max(0.25, Math.min(4.0, safeTempo / pitchFactor));
    // Clamp WSOLA factor safely in two passes if outside [0.5, 2.0]
    if (combinedTempo >= 0.5 && combinedTempo <= 2.0) {
      current = timeStretchWsola(current, sampleRate, combinedTempo);
    } else {
      current = timeStretchWsola(current, sampleRate, safeTempo);
      current = timeStretchWsola(current, sampleRate, 1 / pitchFactor);
    }
    current = resampleLinear(current, pitchFactor);
    return current;
  }

  return timeStretchWsola(current, sampleRate, safeTempo);
}
