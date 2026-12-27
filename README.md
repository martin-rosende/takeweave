# Takeweave · Audio sync and drift correction

[**Open the live editor**](https://martin-rosende.github.io/takeweave/) · No signup or upload. Press Play and switch to Aligned.

Two recorders capture the same event. One starts late, drifts and drops a chunk of audio. Sliding the track fixes one end and breaks the other.

[![Two paper tapes drift apart. A thread links matching sounds and pulls the tapes into sync.](docs/film.webp)](https://github.com/martin-rosende/takeweave/releases/download/v0.1.0/Takeweave.mp4)

[Watch the 30-second film with sound](https://github.com/martin-rosende/takeweave/releases/download/v0.1.0/Takeweave.mp4) · The animation illustrates the clock drift at 20× scale.

**[Download the offline editor](https://github.com/martin-rosende/takeweave/releases/download/v0.1.0/index.html)** · [How synchronization works](docs/method.md) · [Run the benchmark](tests/benchmark.js)

![Two takes with a 420 ms start offset and a missing section at 24 seconds](docs/studio.png)

Open `index.html` in a recent desktop browser. If the link shows code, save the file as HTML or download the repository ZIP. The editor runs from one file with no server, accounts or remote assets.

## Hear it in 30 seconds

1. Press Play with **A + B** selected. The example uses two synthetic recordings of the same sounds.
2. Switch from **Original** to **Aligned** during playback. The double hits should collapse into one.
3. Choose **Find cut**. Zoom in and select **B only**. The orange track falls silent where the recorder lost audio.
4. Export the corrected B track as a mono WAV, or save the alignment report as JSON.

For your own takes, choose **Add recordings**. A sets the timeline. B is resampled to follow it. A never gets mixed into the exported file. The editor reads both files locally and leaves them untouched.

## What it measures

The example has a 420 ms delay, a clock running 1,500 parts per million fast and an 800 ms deletion in B. On the built-in fixture the engine found 118 of 120 anchors and estimated a 799 ms gap on A's timeline. It measures the aligned output again before showing the result.

In 48 synthetic trials with added echoes, the largest initial offset error was 0.39 ms. This measures the fitted start offset, not the precision of every edit. [See the method and limitations](docs/method.md).

## Limits

- Use two recordings of the same event with distinct shared sound. Start within eight seconds of sync and keep the relative delay within that range. The app searches for corresponding waveforms, not similar words.
- Each file must be 8 seconds to 10 minutes and at most 100 MiB. WAV is safest. Browser decoding and available memory vary. Stereo is mixed to mono. Output is 24 kHz, 16-bit PCM, intended for review and editing.
- Silence, unrelated material, repeated loops, large edits and different microphone positions can defeat the matcher. The second pass checks only matched windows. Always listen around cuts.
- Takeweave inserts silence for missing sections. It cannot restore lost sounds. It can skip extra material in B. Timing corrections use linear interpolation and can change pitch slightly.

## Build and verify

```sh
python3 build.py
node --test tests/engine.test.js
node tests/benchmark.js
uv run --with playwright python tests/browser.py
```

The build uses the Python standard library. The browser test needs Chrome and checks six viewport sizes, playback, export, reimport and network isolation. The DSP runs in a Web Worker. No package installation is required to use the editor.

If you want to keep this tool for your next recording, star the repository. When reporting a mismatch, share a synthetic example and the expected timings. Keep private recordings out of issues.

[MIT license](LICENSE) · Manrope and IBM Plex Mono are distributed under their [font licenses](fonts/).
