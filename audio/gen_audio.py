import json
import os
import wave
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
VOICE_WAV = os.path.join(ROOT, "voice", "voice.wav")
WORDS_JSON = os.path.join(ROOT, "voice", "words.json")
OUT_MIX = os.path.join(HERE, "mix.wav")

SR = 48000
DUR = 62.5
N = int(round(DUR * SR))


def read_wav_mono(path):
    with wave.open(path, "rb") as w:
        sr = w.getframerate()
        nch = w.getnchannels()
        raw = w.readframes(w.getnframes())
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
    if nch > 1:
        x = x.reshape(-1, nch).mean(axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        x = signal.resample_poly(x, SR // g, sr // g)
    out = np.zeros(N, dtype=np.float64)
    m = min(len(x), N)
    out[:m] = x[:m]
    return out


def write_wav_stereo(path, stereo):
    s = np.clip(stereo, -1.0, 1.0)
    pcm = (s * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def rms_db(x):
    return 20.0 * np.log10(np.sqrt(np.mean(x ** 2) + 1e-12))


def bandpass(x, lo, hi, order=2):
    sos = signal.butter(order, [lo / (SR * 0.5), hi / (SR * 0.5)], btype="band", output="sos")
    return signal.sosfilt(sos, x)


def lowpass(x, hi, order=2):
    sos = signal.butter(order, hi / (SR * 0.5), btype="low", output="sos")
    return signal.sosfilt(sos, x)


def highpass(x, lo, order=2):
    sos = signal.butter(order, lo / (SR * 0.5), btype="high", output="sos")
    return signal.sosfilt(sos, x)


def add_stereo(buf, t_sec, sig, gain=1.0, pan=0.0):
    i0 = int(round(t_sec * SR))
    if i0 >= N:
        return
    m = min(len(sig), N - i0)
    if m <= 0:
        return
    l_g = gain * np.cos((pan + 1) * np.pi / 4)
    r_g = gain * np.sin((pan + 1) * np.pi / 4)
    buf[i0:i0 + m, 0] += sig[:m] * l_g
    buf[i0:i0 + m, 1] += sig[:m] * r_g


def synth_music():
    rng = np.random.default_rng(1919)
    t = np.arange(N) / SR
    music = np.zeros((N, 2), dtype=np.float64)

    # 120 BPM (0.5s per beat) playful/tense brass-and-strings pulse
    beat_dur = 0.5
    n_beats = int(DUR / beat_dur)
    # Chord roots (Hz) per 4-beat bar
    # Bars 0-23: D minor tension/quirky; Bars 24-27: warm F major (golden analogy); Bars 28-30: C/G -> D major bright finish
    prog = [
        (73.42, [293.66, 349.23, 440.00]),  # Dm
        (73.42, [293.66, 349.23, 440.00]),  # Dm
        (65.41, [261.63, 329.63, 392.00]),  # C
        (58.27, [233.08, 293.66, 349.23]),  # Bb
        (55.00, [220.00, 277.18, 329.63]),  # A
    ]
    warm_prog = [
        (87.31, [349.23, 440.00, 523.25]),  # F
        (65.41, [261.63, 329.63, 392.00]),  # C
        (73.42, [293.66, 369.99, 440.00]),  # D
        (98.00, [392.00, 493.88, 587.33]),  # G
    ]

    for b in range(n_beats):
        tb = b * beat_dur
        if 41.2 <= tb < 50.85:
            root, triad = warm_prog[(b // 4) % len(warm_prog)]
        elif tb >= 57.1:
            root, triad = warm_prog[3]  # bright G major
        else:
            root, triad = prog[(b // 4) % len(prog)]

        # Bass pizzicato on beats 0 and 2
        if b % 2 == 0:
            bl = int(0.35 * SR)
            tt = np.arange(bl) / SR
            env = np.exp(-tt * 9.0) * (1 - np.exp(-tt * 200))
            bass = (np.sin(2 * np.pi * root * tt) + 0.4 * np.sin(4 * np.pi * root * tt)) * env
            add_stereo(music, tb, bass, gain=0.22, pan=-0.05)

        # Light snare/brush tick on off-beats
        if b % 2 == 1 and not (34.8 <= tb <= 41.2):
            sl = int(0.08 * SR)
            tt = np.arange(sl) / SR
            ns = highpass(rng.standard_normal(sl), 2500) * np.exp(-tt * 45.0)
            add_stereo(music, tb, ns, gain=0.05, pan=0.15)

        # Chord pad/pluck
        if b % 2 == 1:
            pl = int(0.28 * SR)
            tt = np.arange(pl) / SR
            env = np.exp(-tt * 10.0) * (1 - np.exp(-tt * 150))
            chord = sum(np.sin(2 * np.pi * f * tt) for f in triad) / 3.0
            add_stereo(music, tb, lowpass(chord, 1600) * env, gain=0.12, pan=-0.15 if (b % 4 == 1) else 0.15)

    return music


def synth_sfx():
    rng = np.random.default_rng(42)
    sfx = np.zeros((N, 2), dtype=np.float64)

    def pop_sfx(t_sec, freq=320, pan=0.0, gain=0.4):
        l = int(0.14 * SR)
        tt = np.arange(l) / SR
        f = freq * np.exp(-tt * 22.0) + 90.0
        phase = 2 * np.pi * np.cumsum(f) / SR
        sig = np.sin(phase) * np.exp(-tt * 26.0) + 0.3 * bandpass(rng.standard_normal(l), 800, 3500) * np.exp(-tt * 40.0)
        add_stereo(sfx, t_sec, sig, gain=gain, pan=pan)

    def whoosh(t_sec, dur=0.5, gain=0.25):
        l = int(dur * SR)
        tt = np.arange(l) / SR
        env = np.sin(np.pi * tt / dur) ** 2
        sig = bandpass(rng.standard_normal(l), 250, 1400) * env
        add_stereo(sfx, t_sec, sig, gain=gain, pan=0.0)

    # Hook car/wave whoosh + flash
    whoosh(1.8, 0.7, 0.30)
    pop_sfx(4.0, 520, 0.0, 0.25)

    # Tank groan (11.5-13.0s)
    gl = int(1.4 * SR)
    tt = np.arange(gl) / SR
    groan = np.sin(2 * np.pi * (68 + 8 * np.sin(2 * np.pi * 2.5 * tt)) * tt) * np.sin(np.pi * tt / 1.4)
    add_stereo(sfx, 11.7, lowpass(groan, 400), gain=0.35, pan=-0.1)

    # Rivet pops (22.6 - 24.4s)
    for pt, pan in [(22.65, -0.3), (23.15, 0.35), (23.60, -0.2), (24.05, 0.25), (24.35, 0.0)]:
        pop_sfx(pt, freq=480, pan=pan, gain=0.55)

    # Big tank burst bang (25.15s) + wave roar (25.3 - 31.4s)
    bl = int(1.6 * SR)
    tt = np.arange(bl) / SR
    boom = np.sin(2 * np.pi * (95 * np.exp(-tt * 7.0) + 32) * tt) * np.exp(-tt * 4.5)
    crack = bandpass(rng.standard_normal(bl), 300, 4000) * np.exp(-tt * 14.0)
    add_stereo(sfx, 25.15, boom * 0.9 + crack * 0.7, gain=0.9, pan=0.0)

    rl = int(6.2 * SR)
    tt = np.arange(rl) / SR
    roar = lowpass(rng.standard_normal(rl), 650) * np.minimum(1.0, tt / 0.4) * np.exp(-np.maximum(0, tt - 4.5) * 1.2)
    add_stereo(sfx, 25.4, roar, gain=0.45, pan=0.0)

    # Houses snap + bridge crumple (31.8s, 33.6s)
    pop_sfx(31.9, freq=220, pan=-0.25, gain=0.55)
    pop_sfx(33.7, freq=180, pan=0.25, gain=0.6)

    # Analogy soda fizz + cap pop (43.8s, 45.2s)
    fl = int(1.8 * SR)
    tt = np.arange(fl) / SR
    fizz = highpass(rng.standard_normal(fl), 3200) * np.sin(np.pi * tt / 1.8)
    add_stereo(sfx, 43.2, fizz, gain=0.22, pan=0.1)
    pop_sfx(45.1, freq=650, pan=0.0, gain=0.5)

    # Engineer stamp thud (54.65s)
    pop_sfx(54.65, freq=150, pan=0.0, gain=0.6)

    # Gentle whooshes on transitions
    whoosh(41.0, 0.55, 0.22)
    whoosh(50.7, 0.5, 0.20)
    whoosh(57.0, 0.5, 0.18)

    return sfx


def main():
    voice = read_wav_mono(VOICE_WAV)
    with open(WORDS_JSON, "r", encoding="utf-8") as f:
        words = json.load(f)

    # Build speech envelope for music ducking (-3 dB during words)
    duck = np.ones(N, dtype=np.float64)
    for w in words:
        i0 = max(0, int((w["start"] - 0.05) * SR))
        i1 = min(N, int((w["end"] + 0.08) * SR))
        duck[i0:i1] = 10 ** (-3.0 / 20.0)
    # Smooth ducking envelope
    win = int(0.08 * SR)
    duck = np.convolve(duck, np.ones(win) / win, mode="same")

    music = synth_music() * duck[:, None]
    sfx = synth_sfx()

    # Balance relative to voice RMS: music -10 dB (+3 dB standard), sfx -6 dB
    v_rms = rms_db(voice[voice != 0])
    m_rms = rms_db(music.mean(axis=1))
    s_rms = rms_db(sfx.mean(axis=1)[sfx.mean(axis=1) != 0])

    music *= 10 ** ((v_rms - 10.0 - m_rms) / 20.0)
    sfx *= 10 ** ((v_rms - 6.0 - s_rms) / 20.0)

    voice_st = np.stack([voice, voice], axis=1)
    mix = voice_st + music + sfx

    # Normalize to ~ -15 LUFS proxy & soft-limit at -1.2 dBTP
    cur_rms = rms_db(mix.mean(axis=1))
    mix *= 10 ** ((-15.0 - cur_rms) / 20.0)
    ceil = 10 ** (-1.2 / 20.0)
    peak = np.max(np.abs(mix))
    if peak > ceil:
        mix = np.tanh(mix / ceil) * ceil

    write_wav_stereo(OUT_MIX, mix)
    print(f"Wrote {OUT_MIX} ({DUR}s, peak={20*np.log10(np.max(np.abs(mix))+1e-12):.2f} dBFS)")


if __name__ == "__main__":
    main()
