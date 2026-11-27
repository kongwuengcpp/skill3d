import asyncio
import json
import os
import subprocess
import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__))
MP3_PATH = os.path.join(HERE, "voice.mp3")
WAV_PATH = os.path.join(HERE, "voice.wav")
WORDS_PATH = os.path.join(HERE, "words.json")

SCRIPT = (
    "A giant tank of pancake syrup flooded Boston and outran every car in town. "
    "It's January 1919, and a five-story steel drum on the harbor holds twelve thousand tons of sweet molasses. "
    "The tank leaks from day one, groaning every time it's filled. "
    "Instead of fixing it, the company paints the whole thing brown to hide the drips, "
    "while neighborhood kids line up with buckets for free syrup. "
    "Then a warm afternoon hits after a freezing week, and the rivets start popping like firecrackers. "
    "One loud bang later, the steel splits wide open and sends a twenty-five-foot wave tearing down the street at thirty-five miles an hour. "
    "Houses snap like toothpicks, and a train bridge crumples in seconds. "
    "Luckily, the syrup wasn't boiling hot. "
    "Unluckily, the cold air turned it into thick glue that trapped everyone inside. "
    "You see, warm molasses ferments and builds gas like a shaken soda bottle left in the sun. "
    "Add twelve thousand tons of liquid weight pushing from above, and thin brittle steel never stood a chance. "
    "Twenty-one people died, and the city finally forced engineers to sign and stamp every building plan before construction. "
    "And locals swore that for decades, Boston streets still smelled like breakfast on a hot summer day."
)

VOICE = "en-US-AndrewNeural"
RATE = "+12%"


async def main():
    communicate = edge_tts.Communicate(SCRIPT, VOICE, rate=RATE, boundary="WordBoundary")
    words = []
    with open(MP3_PATH, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 10_000_000.0
                dur = chunk["duration"] / 10_000_000.0
                words.append({
                    "word": chunk["text"],
                    "start": round(start, 3),
                    "end": round(start + dur, 3),
                })

    # Convert to 48kHz stereo WAV (pad 0.1s at start? No, style bible: voice starts at frame 1-4)
    subprocess.run(
        ["ffmpeg", "-y", "-i", MP3_PATH, "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", WAV_PATH],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    os.remove(MP3_PATH)

    with open(WORDS_PATH, "w", encoding="utf-8") as f:
        json.dump(words, f, indent=2)

    dur = words[-1]["end"] if words else 0
    print(f"Generated {len(words)} words, last word ends at {dur:.2f}s ({len(words)/max(dur,1):.2f} w/s)")


if __name__ == "__main__":
    asyncio.run(main())
