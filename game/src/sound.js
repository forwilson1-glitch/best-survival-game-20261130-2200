// Ember Isle — tiny synthesised sound effects. No audio files, no network:
// every blip is an oscillator through a gain envelope, built with the
// Web Audio API the moment the player first interacts. M toggles mute.
export function createSound() {
  let audio = null;
  let muted = false;

  function ensure() {
    if (!audio) {
      try {
        audio = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        audio = null;
      }
    }
    if (audio && audio.state === 'suspended') void audio.resume();
    return audio;
  }

  function blip(frequency, duration, type, volume) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    gather() {
      // A slightly different pitch each chop so repeated gathering never
      // sounds like a stuck key.
      const step = 520 + Math.random() * 90;
      blip(step, 0.09, 'triangle', 0.12);
      blip(step * 1.5, 0.07, 'triangle', 0.08);
    },
    craft() {
      blip(330, 0.12, 'square', 0.07);
      blip(495, 0.14, 'square', 0.06);
    },
    bite() {
      blip(140, 0.18, 'sawtooth', 0.14);
    },
    slain() {
      blip(220, 0.1, 'triangle', 0.1);
      blip(330, 0.16, 'triangle', 0.1);
    },
    eat() {
      blip(440, 0.08, 'sine', 0.1);
    },
    nightfall() {
      blip(196, 0.3, 'sine', 0.1);
      blip(147, 0.4, 'sine', 0.09);
    },
    dawn() {
      blip(392, 0.2, 'sine', 0.08);
      blip(523, 0.3, 'sine', 0.08);
    },
    over() {
      blip(262, 0.25, 'triangle', 0.1);
      blip(196, 0.35, 'triangle', 0.1);
      blip(131, 0.5, 'triangle', 0.1);
    },
  };
}
