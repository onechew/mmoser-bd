/**
 * A fire alarm bell, made in the browser (no sound file to license): a hammer striking a bell about eighteen times a
 * second for three seconds, the way an electric alarm bell rings. Browsers allow sound only after the visitor has
 * clicked or typed on the page, so until then the bell stays silent.
 */
let ctx: AudioContext | null = null;
const wake = () => { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no audio here */ } };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { passive: true });

export function ringBell(seconds = 3, volume = 0.18) {
  if (!ctx || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + 0.05, out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination);
  const strike = ctx.createGain(); strike.gain.value = 0; strike.connect(out);
  // a bell's partials: the strike tone and its inharmonic overtones
  for (const [f, a] of [[1180, 1], [2290, 0.5], [3420, 0.32], [5130, 0.16]] as const) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = a; o.connect(g); g.connect(strike); o.start(t0); o.stop(t0 + seconds + 0.4);
  }
  const rate = 18;
  for (let t = 0; t < seconds; t += 1 / rate) { strike.gain.setValueAtTime(1, t0 + t); strike.gain.setTargetAtTime(0.25, t0 + t + 0.002, 0.02); }
  strike.gain.setTargetAtTime(0, t0 + seconds, 0.12);
  setTimeout(() => out.disconnect(), (seconds + 1) * 1000);
}
