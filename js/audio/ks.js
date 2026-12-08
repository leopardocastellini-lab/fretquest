// Karplus–Strong plucked-string synthesis. Used for reference tones, ear training and demos.
// Pure function (no browser APIs) so the DSP tests can use it to fake guitar notes.

/**
 * @param {number} sr sample rate
 * @param {number} freq fundamental frequency in Hz
 * @param {{dur?:number, decay?:number, bright?:number, rand?:()=>number}} opts
 *   decay: seconds for the note to fall by 60 dB; bright: 0..1 pick brightness
 */
export function karplusStrong(sr, freq, { dur = 1.6, decay = 2.5, bright = 0.55, rand = Math.random } = {}) {
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  const P = sr / freq; // desired period in samples
  const D = P - 0.5; // the two-point average adds half a sample of delay
  const n0 = Math.min(len, Math.ceil(P) + 1);
  // Excitation: a burst of low-passed noise (darker = softer pluck)
  let lp = 0, mean = 0;
  for (let n = 0; n < n0; n++) {
    lp += bright * (rand() * 2 - 1 - lp);
    out[n] = lp;
    mean += lp;
  }
  mean /= n0;
  for (let n = 0; n < n0; n++) out[n] -= mean;
  // Feedback loop with a fractional delay (linear interpolation) for accurate pitch
  const g = Math.pow(10, -3 / (decay * freq));
  for (let n = n0; n < len; n++) {
    const pos = n - D;
    const i = Math.floor(pos);
    const fr = pos - i;
    const a = out[i] + (out[i + 1] - out[i]) * fr;
    const b = out[i - 1] + (out[i] - out[i - 1]) * fr;
    out[n] = g * 0.5 * (a + b);
  }
  // Normalize and fade out the tail
  let peak = 0;
  for (let n = 0; n < len; n++) peak = Math.max(peak, Math.abs(out[n]));
  const k = peak > 0 ? 0.9 / peak : 1;
  const fade = Math.floor(sr * 0.08);
  for (let n = 0; n < len; n++) {
    out[n] *= k;
    if (n > len - fade) out[n] *= (len - n) / fade;
  }
  return out;
}
