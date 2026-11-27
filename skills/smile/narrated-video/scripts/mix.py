"""Put the voice and the music under the picture.

Usage: python3 -I mix.py <workdir> <music file> <out.mp4> [music volume, default 0.10]

- The voice (<workdir>/narration.wav) is normalised to -16 LUFS.
- The music is looped with a 3 s crossfade when it is shorter than the video, faded in (2.5 s)
  and out (4 s), set to the given volume and ducked further under the voice with a sidechain.
  0.10 puts a typical Pixabay track (about -12 LUFS) roughly 20 dB under the voice.
- The picture (<workdir>/video-only.mp4) is copied, not re-encoded.
"""
import os, subprocess, sys, tempfile

work, music, out = (os.path.abspath(a) for a in sys.argv[1:4])
vol = float(sys.argv[4]) if len(sys.argv) > 4 else 0.10
video, voice = os.path.join(work, "video-only.mp4"), os.path.join(work, "narration.wav")


def duration(f):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))


D, M, XF = duration(video), duration(music), 3.0
bed = music
if M < D + 1:
    copies = 2
    while copies * M - (copies - 1) * XF < D + 1:
        copies += 1
    bed = os.path.join(tempfile.mkdtemp(), "bed.wav")
    inputs = sum((["-i", music] for _ in range(copies)), [])
    chain, last = [], "[0:a]"
    for i in range(1, copies):
        chain.append(f"{last}[{i}:a]acrossfade=d={XF}:c1=tri:c2=tri[x{i}]")
        last = f"[x{i}]"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(chain), "-map", last, bed], check=True)

fade_out = max(0.0, D - 4)
graph = (
    f"[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad=whole_dur={D},"
    f"aformat=sample_rates=44100:channel_layouts=stereo,asplit[v][key];"
    f"[2:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:{D},volume={vol},"
    f"afade=t=in:d=2.5,afade=t=out:st={fade_out}:d=4[m];"
    f"[m][key]sidechaincompress=threshold=0.04:ratio=4:attack=30:release=600[duck];"
    f"[v][duck]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]"
)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-i", voice, "-i", bed, "-filter_complex", graph,
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", str(D),
                "-movflags", "+faststart", out], check=True)
print(out, f"{D:.1f}s", "looped" if bed != music else "single pass")
