import type { AlertEvent } from '../types/trading';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Plays a soft institutional ultrasonic chime using Web Audio API
 * (distinct harmonic profiles for Entry, Profit Exit, Loss Exit, Veto, and Test).
 */
export function playDeskChime(type: AlertEvent['type'], pnl?: number): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes: number[] =
      type === 'ENTRY'
        ? [587.33, 880.0, 1174.66] // D5 -> A5 -> D6 bright chime
        : type === 'EXIT'
          ? (pnl ?? 0) >= 0
            ? [523.25, 659.25, 1046.5] // C5 -> E5 -> C6 positive chime
            : [440.0, 349.23] // A4 -> F4 soft descending alert
          : type === 'VETO'
            ? [329.63, 277.18]
            : [659.25, 987.77]; // E5 -> B5 test chime

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.3);
    });
  } catch {
    // Ignore audio context autoplay restrictions cleanly
  }
}

/**
 * Fires native OS/Browser Desktop Toast Notification when permitted.
 */
export function fireDesktopToast(alert: AlertEvent): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    if (Notification.permission === 'granted') {
      new Notification(alert.title, {
        body: alert.body,
        silent: true,
      });
    } else if (Notification.permission === 'default') {
      void Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification(alert.title, { body: alert.body, silent: true });
        }
      });
    }
  } catch {
    // Fallback to in-app toast banner in sandboxed iframes
  }
}
