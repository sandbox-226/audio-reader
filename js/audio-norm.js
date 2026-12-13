// Client-side ITU-R BS.1770 K-weighted speech-gated loudness normalizer (-18.0 LUFS default),
// optional anti-rumble high-pass filter & dynamic envelope peak limiter,
// trailing pause insertion, WAV/MP3 encoders,
// and near-silent PCM WAV generator for iOS lock-screen audio session keep-alive.

import { Mp3Encoder } from '../vendor/lamejs.js';

const DEFAULT_SAMPLE_RATE = 44100;
export const DEFAULT_MP3_BITRATE_KBPS = 128;

export function isMp3EncoderAvailable() {
  return typeof Mp3Encoder === 'function';
}

export function decodeWavPcm(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  if (arrayBuffer.byteLength < 44 || view.getUint32(0, false) !== 0x52494646) {
    // Raw float32 PCM fallback (aligned to 4-byte float32 elements)
    const alignedBytes = arrayBuffer.byteLength - (arrayBuffer.byteLength % 4);
    const copy = new Uint8Array(arrayBuffer, 0, alignedBytes).slice();
    return {
      samples: new Float32Array(copy.buffer),
      sampleRate: DEFAULT_SAMPLE_RATE,
    };
  }
  let offset = 12;
  let sampleRate = DEFAULT_SAMPLE_RATE;
  let numChannels = 1;
  let bitsPerSample = 16;
  let audioFormat = 1;
  let dataStart = 44;
  let dataLen = arrayBuffer.byteLength - 44;

  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkId = view.getUint32(offset, false);
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 0x666d7420) {
      // 'fmt '
      if (offset + 24 > arrayBuffer.byteLength) break;
      audioFormat = view.getUint16(offset + 8, true);
      numChannels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (chunkId === 0x64617461) {
      // 'data'
      dataStart = offset + 8;
      const effectiveSize = chunkSize === 0 ? arrayBuffer.byteLength - dataStart : chunkSize;
      dataLen = Math.max(0, Math.min(effectiveSize, arrayBuffer.byteLength - dataStart));
      break;
    }
    offset += 8 + chunkSize + (chunkSize & 1);
  }

  const supportedBps =
    bitsPerSample === 8 || bitsPerSample === 16 || bitsPerSample === 24 || bitsPerSample === 32;
  if (
    numChannels <= 0 ||
    !supportedBps ||
    sampleRate <= 0 ||
    dataStart > arrayBuffer.byteLength ||
    dataLen <= 0
  ) {
    return { samples: new Float32Array(0), sampleRate: sampleRate > 0 ? sampleRate : DEFAULT_SAMPLE_RATE };
  }

  const bytesPerSample = Math.max(1, bitsPerSample >> 3);
  const frameCount = Math.max(0, Math.floor(dataLen / (bytesPerSample * numChannels)));
  const mono = new Float32Array(frameCount);

  if (audioFormat === 3 && bitsPerSample === 32) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < numChannels; c++) {
        sum += view.getFloat32(dataStart + (i * numChannels + c) * 4, true);
      }
      mono[i] = sum / numChannels;
    }
  } else if (bitsPerSample === 8) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < numChannels; c++) {
        sum += (view.getUint8(dataStart + i * numChannels + c) - 128) / 128.0;
      }
      mono[i] = sum / numChannels;
    }
  } else if (bitsPerSample === 24) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < numChannels; c++) {
        const pos = dataStart + (i * numChannels + c) * 3;
        let val = view.getUint8(pos) | (view.getUint8(pos + 1) << 8) | (view.getUint8(pos + 2) << 16);
        if (val & 0x800000) val |= ~0xffffff;
        sum += val / 8388608.0;
      }
      mono[i] = sum / numChannels;
    }
  } else if (bitsPerSample === 32) {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < numChannels; c++) {
        sum += view.getInt32(dataStart + (i * numChannels + c) * 4, true) / 2147483648.0;
      }
      mono[i] = sum / numChannels;
    }
  } else {
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < numChannels; c++) {
        const s = view.getInt16(dataStart + (i * numChannels + c) * 2, true);
        sum += s / 32768.0;
      }
      mono[i] = sum / numChannels;
    }
  }
  return { samples: mono, sampleRate };
}

/**
 * Exact ITU-R BS.1770-4 K-weighting biquad cascade (pre-filter shelf + RLB high-pass) for 44.1 / 48 kHz,
 * followed by 400ms 75%-overlapping gated block energy measurement.
 */
function applyBiquad(input, b0, b1, b2, a1, a2) {
  const out = new Float32Array(input.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    out[i] = y0;
  }
  return out;
}

function computeKWeightParams(sampleRate) {
  // Bilinear transform of ITU-R BS.1770-4 analog prototypes for arbitrary sampleRate
  // Stage 1: high-shelf (+4 dB above ~1.68 kHz)
  const f0_1 = 1681.974450955533;
  const G = 3.999843853973347;
  const Q_1 = 0.7071752369554196;
  const K1 = Math.tan((Math.PI * f0_1) / sampleRate);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  const a0_1 = 1 + K1 / Q_1 + K1 * K1;
  const b0_1 = (Vh + (Vb * K1) / Q_1 + K1 * K1) / a0_1;
  const b1_1 = (2 * (K1 * K1 - Vh)) / a0_1;
  const b2_1 = (Vh - (Vb * K1) / Q_1 + K1 * K1) / a0_1;
  const a1_1 = (2 * (K1 * K1 - 1)) / a0_1;
  const a2_1 = (1 - K1 / Q_1 + K1 * K1) / a0_1;

  // Stage 2: RLB high-pass (~38 Hz)
  const f0_2 = 38.13547087602444;
  const Q_2 = 0.5003270373238773;
  const K2 = Math.tan((Math.PI * f0_2) / sampleRate);
  const a0_2 = 1 + K2 / Q_2 + K2 * K2;
  const b0_2 = 1 / a0_2;
  const b1_2 = -2 / a0_2;
  const b2_2 = 1 / a0_2;
  const a1_2 = (2 * (K2 * K2 - 1)) / a0_2;
  const a2_2 = (1 - K2 / Q_2 + K2 * K2) / a0_2;

  return { b0_1, b1_1, b2_1, a1_1, a2_1, b0_2, b1_2, b2_2, a1_2, a2_2 };
}

export function measureSpeechLufs(samples, sampleRate = DEFAULT_SAMPLE_RATE) {
  const n = samples?.length || 0;
  if (!samples || n < Math.floor(sampleRate * 0.05)) return -70.0;
  const { b0_1, b1_1, b2_1, a1_1, a2_1, b0_2, b1_2, b2_2, a1_2, a2_2 } =
    computeKWeightParams(sampleRate);
  const blockLen = Math.max(1, Math.round(sampleRate * 0.4));
  const stepLen = Math.max(1, Math.round(sampleRate * 0.1));

  let x1_1 = 0,
    x2_1 = 0,
    y1_1 = 0,
    y2_1 = 0;
  let x1_2 = 0,
    x2_2 = 0,
    y1_2 = 0,
    y2_2 = 0;

  if (n < blockLen) {
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const x0 = samples[i];
      const s1 = b0_1 * x0 + b1_1 * x1_1 + b2_1 * x2_1 - a1_1 * y1_1 - a2_1 * y2_1;
      x2_1 = x1_1;
      x1_1 = x0;
      y2_1 = y1_1;
      y1_1 = s1;

      const kw = b0_2 * s1 + b1_2 * x1_2 + b2_2 * x2_2 - a1_2 * y1_2 - a2_2 * y2_2;
      x2_2 = x1_2;
      x1_2 = s1;
      y2_2 = y1_2;
      y1_2 = kw;

      sumSq += kw * kw;
    }
    const ms = sumSq / n;
    return ms > 1e-12 ? -0.691 + 10 * Math.log10(ms) : -70.0;
  }

  const energies = [];
  const ring = new Float32Array(blockLen);
  let ringPos = 0;
  let nextEmitAt = blockLen - 1;

  for (let i = 0; i < n; i++) {
    const x0 = samples[i];
    const s1 = b0_1 * x0 + b1_1 * x1_1 + b2_1 * x2_1 - a1_1 * y1_1 - a2_1 * y2_1;
    x2_1 = x1_1;
    x1_1 = x0;
    y2_1 = y1_1;
    y1_1 = s1;

    const kw = b0_2 * s1 + b1_2 * x1_2 + b2_2 * x2_2 - a1_2 * y1_2 - a2_2 * y2_2;
    x2_2 = x1_2;
    x1_2 = s1;
    y2_2 = y1_2;
    y1_2 = kw;

    ring[ringPos] = kw;
    ringPos += 1;
    if (ringPos === blockLen) ringPos = 0;

    if (i === nextEmitAt) {
      let sumSq = 0;
      for (let k = ringPos; k < blockLen; k++) {
        const v = ring[k];
        sumSq += v * v;
      }
      for (let k = 0; k < ringPos; k++) {
        const v = ring[k];
        sumSq += v * v;
      }
      energies.push(sumSq / blockLen);
      nextEmitAt += stepLen;
    }
  }

  // Absolute gate at -70 LUFS
  const absThresh = Math.pow(10, (-70 + 0.691) / 10);
  const gated1 = energies.filter((e) => e > absThresh);
  if (!gated1.length) return -70.0;

  const mean1 = gated1.reduce((a, b) => a + b, 0) / gated1.length;
  const relLufs = -0.691 + 10 * Math.log10(mean1) - 10.0;
  const relThresh = Math.pow(10, (relLufs + 0.691) / 10);
  const gated2 = gated1.filter((e) => e >= relThresh);
  const finalMean = (gated2.length ? gated2 : gated1).reduce((a, b) => a + b, 0) / (gated2.length || gated1.length);
  return finalMean > 1e-12 ? -0.691 + 10 * Math.log10(finalMean) : -70.0;
}

export function encodeWavPcm16(samples, sampleRate = DEFAULT_SAMPLE_RATE) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let pos = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    pos += 2;
  }
  return buffer;
}

export function encodeMp3Pcm16(samples, sampleRate = DEFAULT_SAMPLE_RATE, kbps = DEFAULT_MP3_BITRATE_KBPS) {
  if (!isMp3EncoderAvailable()) {
    throw new Error('Mp3Encoder is not available.');
  }
  const numSamples = samples.length;
  const pcm = new Int16Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const blockSize = 1152;
  const chunks = [];
  let totalBytes = 0;

  const pushBuf = (buf) => {
    if (!buf || !buf.length) return;
    const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    // Copy slice so subsequent encoder calls cannot overwrite internal buffers
    const copy = new Uint8Array(view.length);
    copy.set(view);
    chunks.push(copy);
    totalBytes += copy.length;
  };

  for (let i = 0; i < numSamples; i += blockSize) {
    const slice = pcm.subarray(i, Math.min(i + blockSize, numSamples));
    pushBuf(encoder.encodeBuffer(slice));
  }
  pushBuf(encoder.flush());

  const out = new Uint8Array(totalBytes);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out.buffer;
}

export function stripMp3NonAudioHeaders(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  let offset = 0;
  // Strip optional leading ID3v2 tag
  if (u8.length >= 10 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
    const size =
      ((u8[6] & 0x7f) << 21) |
      ((u8[7] & 0x7f) << 14) |
      ((u8[8] & 0x7f) << 7) |
      (u8[9] & 0x7f);
    const hasFooter = (u8[5] & 0x10) !== 0;
    offset = 10 + size + (hasFooter ? 10 : 0);
    if (offset >= u8.length) return new Uint8Array(0);
  }
  // Scan to first valid MPEG audio frame sync (11 set bits: 0xFF 0xE0)
  for (let i = offset; i + 1 < u8.length; i++) {
    if (u8[i] === 0xff && (u8[i + 1] & 0xe0) === 0xe0) {
      return u8.subarray(i);
    }
  }
  return u8.subarray(offset);
}

export function trimAndCapSilences(
  samples,
  sampleRate = DEFAULT_SAMPLE_RATE,
  {
    leadPadMs = 35,
    tailPadMs = 50,
    maxInternalSilenceMs = 950,
    targetInternalSilenceMs = 700,
  } = {}
) {
  if (!samples || !samples.length || sampleRate <= 0) return samples;
  const hop = Math.max(1, Math.round(sampleRate * 0.01));
  const nFrames = Math.floor(samples.length / hop);
  if (nFrames < 5) return samples;

  const rms = new Float32Array(nFrames);
  const nz = [];
  for (let f = 0; f < nFrames; f++) {
    let sumSq = 0;
    const base = f * hop;
    for (let i = 0; i < hop; i++) {
      const v = samples[base + i];
      sumSq += v * v;
    }
    const r = Math.sqrt(sumSq / hop);
    rms[f] = r;
    if (r > 1e-4) nz.push(r);
  }
  if (!nz.length) return samples;

  nz.sort((a, b) => a - b);
  const pctIdx = Math.min(nz.length - 1, Math.floor((nz.length - 1) * 0.85));
  const speechRms = nz[pctIdx];
  const thresh = Math.max(0.0005, Math.min(0.006, speechRms * 0.04));

  let firstV = -1;
  let lastV = -1;
  for (let f = 0; f < nFrames; f++) {
    if (rms[f] >= thresh) {
      if (firstV === -1) firstV = f;
      lastV = f;
    }
  }
  if (firstV === -1) return samples;

  const leadFrames = Math.max(0, Math.round(leadPadMs / 10));
  const tailFrames = Math.max(0, Math.round(tailPadMs / 10));
  const startS = Math.max(0, (firstV - leadFrames) * hop);
  const endS = Math.min(samples.length, (lastV + 1 + tailFrames) * hop);

  const maxFrames = Math.max(1, Math.round(maxInternalSilenceMs / 10));
  const targetFrames = Math.max(2, Math.round(targetInternalSilenceMs / 10));
  const keepHalfS = Math.floor(targetFrames / 2) * hop;
  const xfadeS = Math.min(Math.round(sampleRate * 0.025), Math.floor(keepHalfS / 2));

  const cuts = [];
  let runStart = -1;
  for (let idx = firstV; idx <= lastV; idx++) {
    if (rms[idx] < thresh && runStart === -1) {
      runStart = idx;
    } else if (rms[idx] >= thresh && runStart !== -1) {
      if (idx - runStart > maxFrames) {
        cuts.push([runStart * hop, idx * hop]);
      }
      runStart = -1;
    }
  }

  const trimmedOuter = startS > 0 || endS < samples.length;
  if (!cuts.length) {
    return trimmedOuter ? samples.slice(startS, endS) : samples;
  }

  const pieces = [];
  let cur = startS;
  for (const [s0, s1] of cuts) {
    const leftEnd = Math.min(s0 + keepHalfS, s1);
    const rightStart = Math.max(s1 - keepHalfS, leftEnd);
    if (rightStart <= leftEnd + xfadeS) continue;
    const leftSeg = samples.slice(cur, leftEnd);
    if (xfadeS > 1 && leftSeg.length >= xfadeS && rightStart + xfadeS <= endS) {
      const segStartInLeft = leftSeg.length - xfadeS;
      for (let i = 0; i < xfadeS; i++) {
        const w = 0.5 * (1 - Math.cos((Math.PI * i) / xfadeS));
        leftSeg[segStartInLeft + i] =
          leftSeg[segStartInLeft + i] * (1 - w) + samples[rightStart + i] * w;
      }
      pieces.push(leftSeg);
      cur = rightStart + xfadeS;
    } else {
      pieces.push(leftSeg);
      cur = rightStart;
    }
  }
  pieces.push(samples.slice(cur, endS));

  const totalLen = pieces.reduce((acc, p) => acc + p.length, 0);
  if (totalLen <= 0) return samples;
  const result = new Float32Array(totalLen);
  let off = 0;
  for (const p of pieces) {
    result.set(p, off);
    off += p.length;
  }
  return result;
}

export function applyHighpassButterworth(samples, sampleRate, cutoffHz = 85) {
  const n = samples.length;
  if (n === 0 || !sampleRate || sampleRate <= 0) return samples;
  const fc = Math.max(40, Math.min(Number(cutoffHz) || 85, 0.45 * sampleRate));
  const w0 = (2 * Math.PI * fc) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b0 = (1 + cosW0) / 2 / a0;
  const b1 = -(1 + cosW0) / a0;
  const b2 = (1 + cosW0) / 2 / a0;
  const a1 = (-2 * cosW0) / a0;
  const a2 = (1 - alpha) / a0;
  return applyBiquad(samples, b0, b1, b2, a1, a2);
}

export function applyDynamicEnvelopeLimiter(
  samples,
  sampleRate,
  ceilingDb = -1.5,
  lookaheadMs = 6.0,
  releaseMs = 60.0
) {
  const n = samples.length;
  if (n === 0 || !sampleRate || sampleRate <= 0) return samples;

  const parsedDb = Number(ceilingDb);
  const cDb = Math.max(-6.0, Math.min(-0.5, Number.isFinite(parsedDb) ? parsedDb : -1.5));
  const ceiling = Math.pow(10, cDb / 20);
  const hop = Math.max(1, Math.round(sampleRate * 0.002));
  const nBlocks = Math.ceil(n / hop);

  const blockPeaks = new Float32Array(nBlocks);
  for (let b = 0; b < nBlocks; b++) {
    const start = b * hop;
    const end = Math.min(n, start + hop);
    let pk = 0;
    for (let i = start; i < end; i++) {
      const av = Math.abs(samples[i]);
      if (av > pk) pk = av;
    }
    blockPeaks[b] = pk;
  }

  const laBlocks = Math.max(1, Math.round(lookaheadMs / 2.0));
  const holdBlocks = 1;
  const targetGain = new Float32Array(nBlocks);
  for (let b = 0; b < nBlocks; b++) {
    const lo = Math.max(0, b - holdBlocks);
    const hi = Math.min(nBlocks, b + laBlocks + 1);
    let winPeak = 0;
    for (let k = lo; k < hi; k++) {
      if (blockPeaks[k] > winPeak) winPeak = blockPeaks[k];
    }
    targetGain[b] = winPeak > ceiling ? ceiling / Math.max(winPeak, 1e-12) : 1.0;
  }

  const releaseCoeff = Math.exp(-hop / (sampleRate * (Math.max(1.0, releaseMs) / 1000)));
  const smoothGain = new Float32Array(nBlocks);
  let g = 1.0;
  for (let b = 0; b < nBlocks; b++) {
    const tg = targetGain[b];
    if (tg < g) {
      g = tg;
    } else {
      g = tg + releaseCoeff * (g - tg);
    }
    smoothGain[b] = g;
  }

  const out = new Float32Array(n);
  const halfHop = hop >> 1;
  for (let i = 0; i < n; i++) {
    const pos = (i - halfHop) / hop;
    let sampleGain;
    if (pos <= 0 || nBlocks === 1) {
      sampleGain = smoothGain[0];
    } else if (pos >= nBlocks - 1) {
      sampleGain = smoothGain[nBlocks - 1];
    } else {
      const b0 = Math.floor(pos);
      const frac = pos - b0;
      sampleGain = smoothGain[b0] * (1 - frac) + smoothGain[b0 + 1] * frac;
    }
    let val = samples[i] * sampleGain;
    if (val > ceiling) val = ceiling;
    else if (val < -ceiling) val = -ceiling;
    out[i] = val;
  }
  return out;
}

function normalizeAndPadSamples(
  rawWavBuffer,
  {
    normalizeLoudness = true,
    targetLufs = -18.0,
    pauseAfterMs = 280,
    voiceCleanupEnabled = false,
    highpassHz = 85,
    limiterCeilingDb = -1.5,
  } = {}
) {
  const { samples, sampleRate } = decodeWavPcm(rawWavBuffer);
  const rawLen = samples.length;

  // 1. Remove DC offset in-place on freshly decoded buffer
  let mean = 0;
  for (let i = 0; i < rawLen; i++) mean += samples[i];
  mean = rawLen ? mean / rawLen : 0;
  for (let i = 0; i < rawLen; i++) samples[i] -= mean;

  // 1b. Trim excess leading/trailing silence and cap long internal silent pauses
  let out = trimAndCapSilences(samples, sampleRate);
  let len = out.length;

  // 1c. Optional anti-rumble 2nd-order Butterworth high-pass filter (before LUFS measurement)
  if (voiceCleanupEnabled && len > 0) {
    out = applyHighpassButterworth(out, sampleRate, highpassHz);
    len = out.length;
  }

  // 2. Normalize speech LUFS (+ legacy soft-knee tanh limiter when dynamic cleanup is disabled)
  const safeTargetLufs = Number.isFinite(Number(targetLufs)) ? Number(targetLufs) : -18.0;
  if (normalizeLoudness && len > 0) {
    const measured = measureSpeechLufs(out, sampleRate);
    if (measured > -65.0) {
      const gainDb = Math.max(-20.0, Math.min(20.0, safeTargetLufs - measured));
      const gain = Math.pow(10, gainDb / 20.0);
      if (voiceCleanupEnabled) {
        for (let i = 0; i < len; i++) {
          out[i] *= gain;
        }
      } else {
        const knee = Math.pow(10, -2.0 / 20.0);
        const ceil = Math.pow(10, -1.0 / 20.0);
        const span = ceil - knee;
        for (let i = 0; i < len; i++) {
          const v = out[i] * gain;
          const absV = Math.abs(v);
          if (absV > knee) {
            out[i] = Math.sign(v) * (knee + span * Math.tanh((absV - knee) / span));
          } else {
            out[i] = v;
          }
        }
      }
    }
  }

  // 3. 6ms micro-fades to eliminate click artifacts between chunks
  const fadeSamples = Math.min(Math.round(sampleRate * 0.006), Math.floor(len / 4));
  for (let i = 0; i < fadeSamples; i++) {
    const w = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    out[i] *= w;
    out[len - 1 - i] *= w;
  }

  // 3b. Optional smooth lookahead dynamic envelope limiter
  if (voiceCleanupEnabled && len > 0) {
    out = applyDynamicEnvelopeLimiter(out, sampleRate, limiterCeilingDb);
    len = out.length;
  }

  // 4. Append exact pause silence so consecutive chunks play naturally even on iOS locked screen
  const rawPauseMs = Number(pauseAfterMs);
  const safePauseMs = Number.isFinite(rawPauseMs) ? Math.max(0, Math.min(30_000, rawPauseMs)) : 0;
  const pauseSamples = Math.max(0, Math.round((sampleRate * safePauseMs) / 1000));
  const padded = new Float32Array(len + pauseSamples);
  padded.set(out, 0);

  return {
    samples: padded,
    sampleRate,
    durationSec: padded.length / sampleRate,
  };
}

export function processChunkWav(rawWavBuffer, opts = {}) {
  const { samples, sampleRate, durationSec } = normalizeAndPadSamples(rawWavBuffer, opts);
  return {
    wavBuffer: encodeWavPcm16(samples, sampleRate),
    durationSec,
  };
}

export function processChunkAudio(
  rawWavBuffer,
  {
    normalizeLoudness = true,
    targetLufs = -18.0,
    pauseAfterMs = 280,
    voiceCleanupEnabled = false,
    highpassHz = 85,
    limiterCeilingDb = -1.5,
    format = 'mp3',
    mp3BitrateKbps = DEFAULT_MP3_BITRATE_KBPS,
  } = {}
) {
  const { samples, sampleRate, durationSec } = normalizeAndPadSamples(rawWavBuffer, {
    normalizeLoudness,
    targetLufs,
    pauseAfterMs,
    voiceCleanupEnabled,
    highpassHz,
    limiterCeilingDb,
  });
  if (format === 'mp3' && isMp3EncoderAvailable()) {
    return {
      audioBuffer: encodeMp3Pcm16(samples, sampleRate, mp3BitrateKbps),
      mimeType: 'audio/mpeg',
      durationSec,
      sampleRate,
    };
  }
  return {
    audioBuffer: encodeWavPcm16(samples, sampleRate),
    mimeType: 'audio/wav',
    durationSec,
    sampleRate,
  };
}

export function concatenateWavBuffers(wavBuffers) {
  if (!wavBuffers.length) return encodeWavPcm16(new Float32Array(0), DEFAULT_SAMPLE_RATE);
  const decoded = wavBuffers.map((b) => decodeWavPcm(b));
  const sr = decoded[0].sampleRate || DEFAULT_SAMPLE_RATE;
  const totalLen = decoded.reduce((acc, d) => acc + d.samples.length, 0);
  const joined = new Float32Array(totalLen);
  let off = 0;
  for (const d of decoded) {
    joined.set(d.samples, off);
    off += d.samples.length;
  }
  return encodeWavPcm16(joined, sr);
}

/**
 * Creates a tiny 2.5-second 22.05 kHz mono WAV containing +/-1 LSB (-90 dBFS) dither.
 * Non-zero samples prevent iOS WebKit from optimizing/suspending the silent audio bridge
 * while remaining completely inaudible to the listener.
 */
export function createSilentKeepAliveWavUrl() {
  const sr = 22050;
  const samples = new Float32Array(Math.round(sr * 2.5));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (i & 1 ? 1 : -1) * 0.000035;
  }
  const wav = encodeWavPcm16(samples, sr);
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
}
