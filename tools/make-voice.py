"""Speaks the sample book: beispiel/audio/<page>-<mode>.mp3.

uv run --with piper-tts --with lameenc python tools/make-voice.py <folder with de_DE-thorsten-high.onnx>
Voice: Thorsten-Voice (CC0), https://www.thorsten-voice.de
"""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import lameenc
from piper import PiperVoice, SynthesisConfig

root = Path(__file__).resolve().parent.parent
voice = PiperVoice.load(str(Path(sys.argv[1]) / "de_DE-thorsten-high.onnx"))
out = root / "beispiel" / "audio"
out.mkdir(exist_ok=True)


def speak(job):
    name, text = job
    chunks = list(voice.synthesize(text, SynthesisConfig(length_scale=1.12)))
    rate = chunks[0].sample_rate
    gap = bytes(2 * int(rate * 0.35))
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(64)
    encoder.set_in_sample_rate(rate)
    encoder.set_channels(1)
    encoder.set_quality(2)
    pcm = gap.join(c.audio_int16_bytes for c in chunks) + gap
    (out / name).write_bytes(encoder.encode(pcm) + encoder.flush())
    print(name, round(len(pcm) / 2 / rate, 1), "s")


pages = json.loads((root / "beispiel" / "buch.json").read_text())["pages"]
jobs = []
for n, page in enumerate(pages, 1):
    jobs.append((f"{n}-author.mp3", page["text"]))
    jobs.append((f"{n}-night.mp3", f'{page["text"]} {page["description"]}'))
with ThreadPoolExecutor(3) as pool:
    list(pool.map(speak, jobs))
