# Sound bible

Numbers live in `data/audio.json`. **Notation:** `BP620/.55` = bandpass, Hz/Q; PK adds dB; LP, HP are Butterworth (Web Audio wants that Q in dB: -3.01). `τ120` decays in ms. Gains are dB. **Every baked buffer is normalised to -23 LUFS** (loops integrated, one-shots loudest 400ms, padded first), so gain -9 is heard at -32. Noise is seeded; the factors are measured once and stored.

## 1 Principles
- *You are the clock*: the band grows only while a wave carries you.
- *The ground makes the waves*: surf sounds sit at the curl; ears find the next wave.
- *One rule in the hands*: a hum says when to stand up.
- *Nothing to count*: praise is an open chord.
- *Quiet, then crisp*: soft noise, one grainy detail.
- Board answers within 20ms, music on the next beat.

## 2 Buses and loudness
`SURF` (sea, board, animals, fire), `MUSIC`, `UI` → `ALL`. Gain = value², τ20; defaults All 80, Surf 100, Music 100; ALL adds +3.9. Master: HP28 → compressor (threshold -6, knee 0, ratio 20, attack .002, release .15) → gain -3.4 (cancels built-in make-up) → WaveShaper, straight to .7, tanh to .84.

|LUFS|sea|music|all|
|---|---|---|---|
|open water, still|-29|-30|-26.5|
|ride, 9m from the curl|-20.5|-25|-19.4|
|tube|-17|-32|-16.8|
|sand|-29|-24.5|-23|

All ±1.5; short-term ≤ -14; true peak ≤ -1.5dBFS.

## 3 The sea in space
Listener: her head, facing with the lens; offsets wrap with the sea. pan = .85·sin(azimuth), no HRTF. `g = 1/(1+d/ref)`, `LP = max(700, 14000/(1+d/22))`, ×.6 behind the lens. Update at 30Hz, τ60.

**Loops**, stereo: render .5s extra, fold the tail over the head at equal power, remove the mean. `±2@1`: gain wanders 2dB (1σ), one new value a second.

|loop, seconds|recipe|
|---|---|
|roarRoll 9.7|body: brown HP70 LP240; tear: pink BP560/.55, RMS +1 over body; spray: white HP3200 LP9000, -23; how each wanders and tumbles: `data/audio.json`|
|roarThrow 7.9|LP300, BP1050, rates ×1.5, tear 0, spray -21|
|far 11.3|brown HP70 LP420 ±2@.5|
|face 6.7|pink HP1400 BP2600/.4|
|wind 8.3|pink BP420/.6 ±2@.7|
|fizzFresh 4.3|1400 sines/s, 1.4–8kHz, τ1.2–4, level σ5, random pan|
|fizzOld 6.1|160/s, .9–6kHz, τ1.5–9|
|bubbles 3.1|60/s, 180–900Hz rising 40%, τ15–60|

- **Curl roar:** two emitters, the nearest born curl on either side of her, swapped over .4s. ref 9, gain 5.8 + 20·log10(power·(size/.85)^1.5) up to size 1.2, from there only ·(size/1.2)^.6: a giant is 6 dB louder than the biggest ordinary wave and sounds deeper, rate (size/.85)^-.3, but never becomes a wall of noise; hollow crossfades Roll→Throw. Channels at pan ±w: .7 within 4m, .1 from 60m.
- **Lip thump** (hollow > .4, Poisson 1.3s): sine 62→42Hz τ120 + brown LP500 τ180 + pink BP900/1 τ90; gain 3, delayed d/343s.
- **Lip about to throw** (hollow ≥ .6): for 1.6s, pink BP300→950/1.2 from the lip, -12→0, roar dips 4; cut in 50ms, thump.
- **Far surf:** -12 + 10·log10(1 + 4Σ power·size/(1+(d/120)²)) over breaks without emitter, maximum -5; -6 more with a curl within 200m.
- **Face hiss:** -19→-11 with steepness, pan .35 to the wall.
- **Foam fizz:** w = `Spot.white`, mean of here and four points at 6m. Fresh -7.5 + 20·log10(w); old -12 riding, -14 still.
- **Wind,** v = speed over water: -26 + 1.36v, maximum -5; BP centre 260 + 38v; windward ear +2.
- **Lap** (gain ×(1-v/9)): 8 variants, sine 350→620Hz in 90ms + pink BP800/1 τ60; -12, Poisson 2.2s.
- **Breath of the swell:** `far` LP300, -12, ×amp·exp(-(s/11)²), s = metres from the crest (every 14.9s).
- **Set lull:** no curl above -36 LUFS for 6s: lap +3, breath +2, animals allowed.

**Tube,** c = cover 0..1, closing τ300, opening τ60:
- all but her curl and rail: -12c, LP16000→2500
- her curl: PK185/6/+8c, PK330/7/+6c, PK494/8/+5c (F♯3 E4 B4, in tune with every chord), high shelf 5kHz -6c; a copy on the other side, LP1400, -11; .35s reverb, send -8
- leaving after 1s: spit, white BP3500/.6, 30ms attack, τ250, 0.

**Under water:** SURF through two LP 16000→420 in 60ms; bubbles -6→-20 over 2.5s; MUSIC LP500, -6, plays on. Surfacing opens in .3s.

## 4 The board
|sound|recipe|gain|
|---|---|---|
|rail r 0..1|5.3s white HP900 BP3100/.5; grain: 4.7s, 150/s Hann grains of 8ms, BP1.6–5k/7, σ4|3 + 20·log10(r^1.2·(v/11)^1.5); grain share .25+.5r; playbackRate .8+.035v; pan .25 to the wet rail|
|load hum, while low|two voices at f ± Δ/2, f = 220·2^(7L/12), L = clamp01(g-1), **Δ = 7(1-L)² Hz: the beating slows and locks at the right moment**; partial peaks .05 .015 .006, LP900|-17 + 14L, τ40; load falling faster than .3 g/s (missed): -8, LP400; silent below L .1|
|stand up, L ≥ .25|nylon chord note nearest f + pink BP500→2400/1 in 220ms|-10 + 8L|
|launch|rail off in 40ms, pink BP700→2600/1 in 180ms, 6 drips (lap, octave up)|-4|
|air|SURF -5, wind +3|τ100|
|landing, impact i, quality q|sine 110→70Hz τ45 + slap pink BP1500/.7 τ60 + spray white HP2500 τ300|-8 + 10i; slap +4(1-q), spray +4q|
|fall|slap, white LP3000 τ350, under water|2|

## 5 Music
**Clock:** beat = 104/7/16 = .92857s (64.6bpm); one swell line = 4 bars of 4/4 = 14.857s. After 8s below 2m/s, bend it ≤ 1.5% until bar 1 meets the crest under her.

|voice (buffer every 3 semitones)|bake|gain|
|---|---|---|
|nylon|Karplus-Strong 32kHz, 2.4s, E3–C♯6: period P = rate/f - .5 (integer + allpass); burst LP1800 soft, LP4500 bright, comb at .18P, mean removed; loop ρ·(x[n]+x[n-1])/2, ρ = 10^(-3/(f·T60)), T60 = 3.4·(165/f)^.62|-3.2, pan -.25|
|keys|FM 24kHz, 3s, 1:1, index .25+1.1e^(-t/.5); tine 14:1 (≤ 9kHz) at .1, τ50; T60 3.6s|-7, pan .25|
|pad, lead|stereo 4s loops, 24kHz, G3–A5: harmonics to 3.2kHz at 1/h^1.45, detuned 0 ±7 cents, bumps 480 and 1150Hz, partials rounded to .25Hz: seamless|pad -11; lead -7, vibrato 5Hz ±6 cents|
|bass|16kHz, 2.6s: tanh 1.5(sin f + .6 sin 2f + .35 sin 3f)|-1.5|
|brushes|tap BP2600 τ28 + 195Hz τ35; kick 92→72Hz τ70; swirl white BP4200/.6, two swells a bar|-7, -9, -16|

All but bass and kick HP160. Room: 1.9s noise reverb, LP 5900→700 as it fades, send -13, bells too.

**Harmony:** melody and bells use D E F♯ A B; over chords with C♯, E replaces D. **Bass D and D6/9 exist only on the sand.**

|part, hours|chart, one chord a bar|open chord|pluck, drums, pad LP|
|---|---|---|---|
|dawn 4.5–7.5, G|Cmaj9×2 G/B×2 Am11×2 Em9×2|A7sus4|P1 – 1600|
|morning –11, D|Gmaj9 D/F♯ Em9 A9sus4 Gmaj9 D/F♯ Bm11 A13sus4|A9sus4|P2 B1 2600|
|noon –14, A|A6/9×2 Gmaj7/A×2 F♯m7 Bm11 E9sus4×2|E9sus4|P1 B1 3000|
|afternoon –16.5, Bm|Bm9 Gmaj9 D/F♯ A/C♯ Bm9 Em11 Gmaj7/A A9|Gmaj7/A|P2 B2 2400|
|gold –19, D|Gmaj9×2 F♯m7×2 Em9×2 A13sus4 A9 Gmaj9 D/F♯ Em9 F♯m7 Bm9 Bm11 Gmaj9 A13sus4|A13sus4|P3 B2 2200|
|dusk –20.5, Em|Em9×2 Cmaj7♯11×2 Bm11 G/B Am11 E9sus4|E9sus4|P3 B1 1700|
|night –4.5, G lydian|Gmaj7♯11×2 Bm11×2 Em9×2 D/F♯×2 Gmaj9×2 Cmaj7♯11×2 Em11×2 Asus2,4×2|Asus2,4|P1 – 1300|
|sand|D6/9×2 Gmaj7/D×2 D6/9×2 Bm11 A13sus4||P1 – 2000|

Voicings (bass, v1–v4): Gmaj9=`G2-A3-B3-D4-F♯4`, Gmaj7♯11=`G2-B3-C♯4-F♯4-A4`, G/B=`B2-G3-D4-G4-B4`, Gmaj7/A=`A2-G3-B3-D4-F♯4`, D/F♯=`F♯2-A3-D4-E4-A4`, F♯m7=`F♯2-A3-C♯4-E4-A4`, Em9=`E2-G3-B3-D4-F♯4`, Em11=`E2-G3-A3-D4-F♯4`, Bm9=`B2-A3-C♯4-D4-F♯4`, Bm11=`B2-A3-D4-E4-F♯4`, Am11=`A2-G3-C4-D4-E4`, Cmaj9=`C3-G3-B3-D4-E4`, Cmaj7♯11=`C3-G3-B3-E4-F♯4`, A9=`A2-G3-B3-C♯4-E4`, A/C♯=`C♯3-A3-B3-E4-A4`, A6/9=`A2-B3-C♯4-E4-F♯4`, E9sus4=`E2-A3-B3-D4-F♯4`, A7sus4=`A2-G3-D4-E4-A4`, A9sus4=`A2-G3-B3-D4-E4`, A13sus4=`A2-G3-D4-F♯4-B4`, Asus2,4=`A2-A3-B3-D4-E4`, D6/9=`D2-A3-B3-E4-F♯4`, Gmaj7/D=`D2-B3-D4-F♯4-G4`.

**Patterns** in eighths, 5 = v2 + octave: P1 `1..3..5.`, P2 `1.35.4.3`, P3 `1.345.43`. B1: kick 1, tap 3. B2: kick 1 and 3&, tap 2 and 4. Both swirl. Keys: 1; even bars also 3&, -5. Bass: 1; odd bars also 3&, -4.

**States**
- *Drift* (open water): pad and nylon at -3, half the notes left out. Three charts without a ride: 30s of silence.
- *Ride* (carried .5s): next beat, three rising nylon eighths; next bar line, chart bar 1 with bass and keys; bar 3 brushes; bar 5 lead; bar 9 bright nylon.
- *Lead:* ladder A4 B4 D5 E5 F♯5 A5 B5. Every two bars three notes (1, 4, next 1) ending on rung n; n starts at 3 and climbs one each time, then turns back. Leaving a tube lifts it one.
- *Tube:* only pad, LP1800, -3; the band returns on the next beat.
- *The wave lets go:* next beat (skip one nearer than 150ms), all play the open chord once, nylon rolled 45ms a note, drums stop, lead holds its rung. Ring two bars, silence one, drift.
- *Fall:* no chord; bass and drums out in 120ms.
- *New part* mid-ride: Em9 as last bar of the four, then the new chart.
- *Sand:* A13sus4 for one bar, then **D6/9 over D2**; the lead walks from its last rung down to D4, a note every two beats. Chart twice, then pad. "One more wave": A13sus4, drift.

**Scheduling:** 60ms timer, look-ahead .3s on the audio clock; notes over 30ms late are dropped. Layers and charts crossfade at equal power for one beat, centred on the bar line. One parameter, one kind of automation; no `cancelAndHoldAtTime`. Offbeats at .56 of the beat. Seeded human error (σ): nylon 9ms, keys 7, bass 5 (+8 late), drums 4, level 1.5dB, pitch 2 cents; chords roll 16ms a note.

## 6 Animals, bells, fire
|sound|recipe|gain, ref, rule|
|---|---|---|
|bell buoy|one pitch each of D5 E5 F♯5 A5 B5; partials .5 1 1.5 2 2.76 4.07, levels .4 1 .35 .4 .2 .1, T60 6 4.5 3 2.2 1.1 .5s|-4, 60m; each crest strikes at 0, ~1.1, ~2.9s, 4 softer each|
|tern|4 harmonics 1100→1650→1250Hz, 350ms, ×3–5|-10, 20m; 6 to 18.5, every 25–50s|
|dolphin|breath, white BP2500/.7, 280ms|-8, 15m|
|whale|breath 1.4s pink LP900; night song, sine + octave gliding between A3 D4 E4 B4|-8, song -16, 40m|
|fire|brown LP300, flutter 7Hz + 7 pops/s, τ1–6, .8–6kHz|-5, 8m|
|shore|pink BP900→400, 2s up, 4s back, each line|-6, 12m|

No animals in a tube.

## 7 Interface
Press: wooden tap, 420Hz τ18 + 1130Hz τ8, -8. Focus: silent. Menu: SURF LP600 -10, MUSIC -6, in 240ms, back in 600. Sliders: 250ms of roarRoll for Surf, else nylon A4. A slider at 0: 78 dB down in 0.1 s (τ11), its sample with it, without a click. Print: each ride's line plucks a ladder note, all within 3.5s. Hidden tab: silent in 150ms, then `suspend()`.

## 8 Budgets and checks
||laptop|phone|
|---|---|---|
|live nodes at most|180|130|
|one-shot voices|40|24|
|convolvers|2|2, room 1s|
|buffers held|48MB (far, wind 24kHz)|32MB (loops 32kHz, one nylon velocity)|
|bake|1.5s|1.5s|

Order: roarRoll, far, face, wind, rail (sound starts), nylon, pad, rest. Per idle slice one note or 400 grains, ≤ 8ms. A ride renders offline ≥ 15× real time on the build machine (measured 17 to 20× there, about 6% of one 2.1 GHz core; 25× was the first guess and would have cost the echo of the room).

`tools/listen.mjs` renders scripted scenes through the live graph (built on any `BaseAudioContext`) and fails on:
- loudness outside section 2; a slider at 0 leaving > -80 LUFS, or less than 60 dB down after 0.1 s (scene `hush`)
- mean > .0005, NaN; loop seam step > 1dB; a sample step 8× the 99.9th percentile outside marked attacks
- crest outside 11–17dB (roar, far, wind), 10–14 (face, rail), 17–28 (fizz)
- **under 200Hz:** below 60Hz only thumps; while bass plays, SURF has PK110/.9/-6 and each bass note stands ≥ 3dB above SURF in its third-octave for 400ms; kick dips bass 3
- mono sum losing > 3dB; pan sign wrong at eight bearings
- any D2 off the sand; notes outside the chart; nylon off by > 3 cents

## 9 Never
Samples. Applause, stingers. Resolving to D at sea. Music louder than the curl, or without rests. Quantised board sounds. Tones at 2.5–5kHz above -30 LUFS. The same one-shot twice running. A voice from her. Tempo following speed.
