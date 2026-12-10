#!/usr/bin/env python3
"""Render a batch of lines with Kokoro. Reads JSON jobs from stdin: [{key, text, voice, lang, speed}], writes <outdir>/<key>.wav (24 kHz mono).
Called by scripts/generate-voice-clips.mjs. Setup: pip install kokoro soundfile  (and espeak-ng on the system path)."""
import json, sys
from kokoro import KPipeline
import soundfile as sf
import numpy as np
out = sys.argv[1]
jobs = json.load(sys.stdin)
pipes = {}
for j in jobs:
    p = pipes.get(j["lang"]) or pipes.setdefault(j["lang"], KPipeline(lang_code=j["lang"]))
    chunks = [np.asarray(a) for _, _, a in p(j["text"], voice=j["voice"], speed=j.get("speed", 1.0))]
    if chunks:
        sf.write("%s/%s.wav" % (out, j["key"]), np.concatenate(chunks), 24000)
        print("ok", j["key"], flush=True)
    else:
        print("empty", j["key"], flush=True)
