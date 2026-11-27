---
name: narrated-video
description: >-
  Make a short narrated explainer video (an mp4 with a human-sounding English
  voice-over and quiet background music) about anything: a feature, a PR set, a
  plan, a project update, an idea. The voice comes from ElevenLabs through snel
  (tier "best"), the music is a Pixabay track downloaded through Chrome and
  mixed under the voice with ffmpeg. Use when I ask for a video, a narrated
  presentation, an explainer, a demo video or "algo como el video de POI-268".
  Everything except the voice and the music (story, length, visuals, a
  companion page) is decided from the context.
---

# Narrated video

Two things are fixed, because Mariano chose them after trying alternatives:
the **voice** and the **music**. Everything else follows the subject.

## What is fixed

### Voice: ElevenLabs through snel, tier "best"

- Call the snel `guide` tool before the first snel use in the session, and
  make sure `snel whoami --json` exits 0.
- Speech goes through `snel api /__snel__/ai/speech` with
  `{"input", "voice", "tier": "best", "instructions"}` (Eleven v4).
  `scripts/make_audio.py` does it per sentence, caches each clip, trims its
  silence and builds the voice track and the timeline.
- **Voice `chris`** with neutral instructions ("Clear, friendly, natural
  narrator… neutral and professional, steady pace") is the default. Never use
  `jessica`, and never ask for a "playful", "warm" or "sultry" style: Mariano
  rejected that as sounding wrong. macOS `say` voices were rejected too.
- Always say which voice id you used, so he can refer to it.
- Narration is in English. Short sentences, one idea each, like talking to
  colleagues. Write numbers and acronyms the way they should be said
  ("thirty minutes", "CSS").
- **Verify the voice**: turn `narration.wav` into an mp3 and run
  `snel ai transcribe <file> -q`, then compare it word by word with the
  script (difflib ratio above 0.99, only harmless differences like
  "on site"/"onsite"). Re-speak any cue that came out wrong.
- The voice is normalised to -16 LUFS in the mix.

### Music: a calm Pixabay track, quiet under the voice

- **A narrated video never ships without music.** If there is no track, get
  one; do not hand over a music-less version.
- If Mariano gives a file, use it. Otherwise download one yourself with the
  Claude in Chrome tools (his ask for the video covers downloading the track):
  search `https://pixabay.com/music/search/<words>/` with words that match the
  mood ("lofi chill" and "calm corporate" fit a team explainer), reject the
  cookie banner, read the result list's durations, prefer a track at least as
  long as the video, open it and click **Free download**. It lands in
  `~/Downloads`. Close the tab afterwards.
- Mix with `scripts/mix.py <workdir> <music> <out.mp4> [volume]`: default
  volume 0.10, which sits about 20 dB under the voice, with sidechain ducking
  while the voice speaks, 2.5 s fade in, 4 s fade out, and a 3 s crossfade loop
  when the track is shorter than the video.
- Never add a credit for the track (title, artist or link) to the video, a page
  or anything else that goes out. The Pixabay license does not require one.

## What follows the context

Story, length (aim for 2 to 4 minutes, never over 5), scenes, look, tone of the
visuals and whether a companion page is worth it: decide from the subject and
the audience. Ask only when the subject itself is unclear.

A pipeline that works, worked through in `examples/` (the POI-268 placement
video):

1. **Gather the facts** first (PRs, tickets, screenshots, docs, the person or
   session who did the work). The video only says what the sources say. Mark
   illustrations as illustrations.
2. **Write `script.json`**: scenes, each a list of cue sentences
   (`examples/poi-268-script.json`).
3. **Speak it**: `python3 -I scripts/make_audio.py <workdir>`. It prints each
   scene's start, length and cue offsets.
4. **Build the deck**: one 1920×1080 HTML page with a `.scene` per scene,
   CSS animations, and `window.seek(t)` that pauses every animation at time
   `t` so capture is frame-exact. Elements carry `data-c="<cue>"` (and
   `data-o="<offset s>"`) and the page turns those into animation delays from
   `timeline.js`, so visuals land on the words. Copy the runtime at the
   bottom of `examples/poi-268-deck.html` rather than rewriting it. Keep a
   fun, bold look with large type unless the subject calls for something else.
5. **Check stills** before the full render:
   `node scripts/render.mjs <deck.html> stills 12 40 75 …`, tile them with
   ffmpeg (`scale=960:540,tile=2x2`) and look at them. Fix overlaps, clipped
   text and class clashes.
6. **Render** the silent picture in the background:
   `node scripts/render.mjs <deck.html> video` (about one second of wall time
   per second of video at 30 fps). Install Playwright beside the scripts with
   `pnpm add playwright`; it launches the installed Google Chrome.
7. **Mix** voice and music with `scripts/mix.py`, then check the result:
   duration, integrated loudness about -16 LUFS (`ebur128`), and a few frames.
8. **Companion page**, when the video is for other people: a snel-ready folder
   with `index.html` (works on a phone, light and dark), the mp4, a poster
   frame and the key screenshots. Publish only when Mariano says so.

Work in the session scratchpad, then save the final mp4 to `~/Videos` (create
it if missing) under a short kebab-case name for what it shows
(`~/Videos/vip-tier-rewards.mp4`). When one ask produces more than one video
(alternative takes on the same topic, a series, versions for different
audiences, one per ticket), put them all in
one folder named for the set (`~/Videos/points-squad-onboarding/`), never
loose in `~/Videos`. Never overwrite a file already there: add `-2`, `-3`.
Only the final mp4s go there; the workdir, audio, frames and companion page
stay in the scratchpad.

Tell Mariano where the final mp4 is, which
voice and which track it uses, and what you did not verify (you cannot listen
to it).
