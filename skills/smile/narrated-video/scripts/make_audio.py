"""Narration for a narrated video.

Usage: python3 -I make_audio.py <workdir>

Reads <workdir>/script.json, a list of scenes: [{"id": "intro", "cues": ["sentence", ...]}, ...].
Speaks each cue with ElevenLabs through snel (tier "best"), trims its silence, and writes:
  <workdir>/narration.wav  the whole voice track, mono 44.1 kHz
  <workdir>/timeline.js    window.TIMELINE = [{id, start, dur, cues: [{start, dur, text}]}]
Cue starts are relative to their scene, so the deck can time its animations to the words.
Speech is cached in <workdir>/audio by voice, instructions and text: changing one cue only re-speaks that cue.

Environment: VOICE (default chris), INSTRUCTIONS (default below).
"""
import hashlib, json, os, subprocess, sys, wave

WORK = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
AUDIO = os.path.join(WORK, "audio")
SNEL = os.environ.get("SNEL_BIN", os.path.expanduser("~/.local/bin/snel"))
VOICE = os.environ.get("VOICE", "chris")
INSTRUCTIONS = os.environ.get(
    "INSTRUCTIONS",
    "Clear, friendly, natural narrator for a product demo to colleagues. Upbeat but neutral and professional, steady pace.",
)
LEAD, GAP, TAIL, SR = 0.5, 0.35, 0.9, 44100

os.makedirs(AUDIO, exist_ok=True)


def speak(text, mp3):
    if os.path.exists(mp3) and os.path.getsize(mp3) > 0:
        return
    body = json.dumps({"input": text, "voice": VOICE, "tier": "best", "instructions": INSTRUCTIONS})
    with open(mp3, "wb") as out:
        subprocess.run([SNEL, "api", "/__snel__/ai/speech", "-d", body], stdout=out, check=True,
                       env={**os.environ, "SNEL_AGENT": "claude-code"})
    if os.path.getsize(mp3) == 0:
        os.remove(mp3)
        sys.exit(f"snel returned no audio for: {text}")


def silence(seconds):
    return b"\x00\x00" * int(round(seconds * SR))


script = json.load(open(os.path.join(WORK, "script.json")))
pcm, timeline, t = bytearray(), [], 0.0
for scene in script:
    start, cues = t, []
    pcm += silence(LEAD)
    t += LEAD
    for i, text in enumerate(scene["cues"]):
        key = hashlib.sha1(f"{VOICE}|{INSTRUCTIONS}|{text}".encode()).hexdigest()[:12]
        mp3 = os.path.join(AUDIO, f"{VOICE}-{key}.mp3")
        wav = os.path.join(AUDIO, f"{scene['id']}-{i}.wav")
        speak(text, mp3)
        trim = "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3, "-af", trim, "-ac", "1", "-ar", str(SR),
                        "-sample_fmt", "s16", wav], check=True)
        with wave.open(wav) as w:
            d = w.getnframes() / w.getframerate()
            pcm += w.readframes(w.getnframes())
        cues.append({"start": round(t - start, 3), "dur": round(d, 3), "text": text})
        t += d
        if i < len(scene["cues"]) - 1:
            pcm += silence(GAP)
            t += GAP
    pcm += silence(TAIL)
    t += TAIL
    timeline.append({"id": scene["id"], "start": round(start, 3), "dur": round(t - start, 3), "cues": cues})

with wave.open(os.path.join(WORK, "narration.wav"), "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(bytes(pcm))
open(os.path.join(WORK, "timeline.js"), "w").write("window.TIMELINE = " + json.dumps(timeline, indent=1) + ";\n")
for s in timeline:
    print(f"{s['id']:12} start {s['start']:7.2f} dur {s['dur']:6.2f}  cues " + " ".join(f"{c['start']:.1f}+{c['dur']:.1f}" for c in s["cues"]))
print(f"TOTAL {t:.1f}s  voice {VOICE}")
