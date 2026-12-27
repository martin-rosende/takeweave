# How two clocks become one timeline

For time t in the reference, read the second recorder at t × (1 + drift) + offset. A constant offset moves a take. The slope accounts for clocks that disagree. A sudden change in offset needs another line.

1. Downmix and decode at 24 kHz. Average each millisecond and remove most of the previous sample to reduce slow variations.
2. Scan up to 300 reference windows. Reverse each 360 ms window and convolve with an eight-second neighborhood on either side using a radix-2 FFT. Normalize by both energies. Reject weak peaks and near ties outside 12 ms of the best lag. Interpolate the winning peak with a parabola.
3. Break the matches into groups when a lag jump exceeds the allowed clock movement plus 9 ms. Take the median pairwise slope and median intercept in each group. Remove points more than 3 ms away and fit again. Require four points per section and at least 35% coverage across all windows.
4. Compare both clock hypotheses in 20 ms blocks near a break. Keep time moving forward in both recordings. Leave zeros where B has no corresponding source. Resample the available samples with short edge fades.
5. Match A to the result again within a one-second radius. The report shows the largest remaining offset among retained matches. A second fit can share the original fit's blind spots.

## Reproduce the test

Run `node tests/benchmark.js` using Node 22 or later. Each 30-second case has an irregular synthetic sound bed, independent noise, gain change and two simulated reflections. Four initial delays, four clock rates and three deletion sizes give 48 cases. The solver receives samples and sample rate only.

On Node 24, all 48 produced the expected number of clock sections. Median absolute start offset error was 0.055 ms, worst 0.390 ms. Median drift error was 4.207 ppm, worst 30.815 ppm. Median gap duration error was 0.041 ms, worst 0.288 ms. Duration accuracy does not establish cut placement accuracy.

The fixtures share a generator and all deletions begin halfway through. No live microphone recordings were used. This is a regression test, not a guarantee of field performance. Sample rates, codecs, clipping, acoustic propagation, speech pauses and reverberation can all change the result.

## A speech sanity check

A separate check used the [Vosk speech example](https://github.com/alphacep/vosk-api/blob/master/python/example/test.wav). The file is not bundled. FFmpeg decoded A to 24 kHz. For B it applied `asetrate=15984,aresample=24000,adelay=315,volume=0.7,aecho=0.8:0.9:44:0.18` to the 16 kHz source. The expected delay was 315 ms and the clock skew about 1,001 ppm. The solver retained 17 of 20 windows and measured 314.98 ms and 999 ppm. This is a transformed copy of one recording, not an independent microphone pair.

To repeat it, download the linked sample and run `node tests/speech.js /path/to/test.wav` with FFmpeg on PATH.
