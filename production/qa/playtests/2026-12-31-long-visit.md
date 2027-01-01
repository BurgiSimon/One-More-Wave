# Long visit: the second visit and the long evening

Tester: an AI tester (long-visit), playing by pictures and key presses; it can find faults, it cannot say whether the game feels good

- Build: commit 5ade692, the frozen one-file page (sha256 67901d1f...). About 90 minutes of game time in the browser, stepped by hand (`manual=1`), without `fresh=1`. "Node" means the sources run without a picture.
- Pictures: `qa/proof/v-long-visit-<nr>.png` ("lv-nr" here). The pictures and logs lay in a temporary folder and are not in the repository.
- Pictures per second were not judged.

## Answer

Yes, the evening holds: hour, finished rides and prints survived every way of closing I tried, and "One more wave" had her on a wave again after 3 to 8 seconds on all three beaches. An hour of play left no error and no sign of a leak. The weak spot is "Just watch": the ghost rides the same corner at Old Rope over and over, for up to five minutes.

## Findings

| Nr | Severity | What | Steps | Proof |
|----|----------|------|-------|-------|
| 1 | S3 | "Just watch" gets stuck between two neighbouring reefs at the end of Old Rope, about (590, 855), east of Long Head. Browser: ten rides of 3 to 9 s in a row there (seconds 132 to 260), and three more such rows in the hour. Node, 40 minutes, six seeds from the usual start: longest row 23, 21, 12, 10, 9 and 8 rides; 34 to 56 % of all waves are there; 11 to 15 of 35 reefs seen. | Seed 33, "Just watch", wait two minutes | lv-1 |
| 2 | S3 | A hint that stands at the moment of landing waits through beach and print and comes back after "One more wave", over the sky: "See the fire? Ride onto the sand when you are done for today", just after she left that fire. | Seed 21 (seed 9 for the other hint), ride onto Long Sand while a hint stands, press "One more wave" | lv-2, lv-3 |
| 3 | S3 | The shelf loses the chosen print when the window grows. Six real prints, the third chosen with the keys, 640x360 to 390x844: Gull Island stands in the middle, the words below say Palm Cay, and Palm Cay is cut by the edge. Still so after 2.5 s. By touch the words change to the neighbour instead. From 390x844 to 844x390 and back it is right. | Shelf with 3 prints or more, choose the third, resize | lv-6 |
| 4 | S4 | A wave ridden straight toward the shore moves the sun and counts for the hints, but not for the print. Carried 5 s and 8 s (5 and 12 m along the wave, the rule asks 25 m), then the sand: only the button, no print, no word why. | Seed 5, steer straight for the beach; seed 21, first landing on Gull Sand | lv-4 |
| 5 | S4 | Title, window turned upright: the name is cut by the right edge ("One Mo") for about 2 s, then whole. Turned back beside Long Head it stands half behind the rock for up to 1 s. | Later visit, title, 844x390 to 390x844 | lv-5 |
| 6 | S4 | Captions on: about two thirds of the 460 captions in the hour are "A wave breaks to the right / left / behind you", at the shortest 6 s apart. | Comfort, captions on, one hour | log only |

Probable places: 1 `src/ride/ghost.ts` (remembers only the last reef); 2 `src/ui/hints.ts`, `Hints.step` (returns the old voice while not playing); 3 `src/ui/prints.ts`, `shelfPage` (nothing brings the row back after a resize); 4 `src/print/recorder.ts`, `close`; 5 `src/ui/name.ts`, `NameWalk.step`.

## What held

- **Three beaches, one after the other (seed 21).** Back at sea near the same beach, before a breaking wave. Carried 4.5, 4.5 and 7.5 s after the press; in the long stretch (seed 33) 3 to 3.5 s. Place, hours, number of rides and date on the prints were right.
- **Closing and opening.** In a ride, with the menu open, on the beach before the print, at the print, and with the tab killed: hour, finished rides and prints were kept. The ride in progress is lost (known). Also tried once with the page running by itself: the hour came back within a quarter of a minute of the day.
- **Pressing on the title of a later visit, then hands off.** 54 tries (nine places, 2 to 90 s of title): 35 carried within 2 s, 9 within 15 s, 10 not within 87 s. The ten began between two waves, five of them at Old Rope. After 20 s without a key she sits down, as designed; I did not measure how fast a steering player gets a wave there.
- **Memory** after cleaning up: 27.9 MB at minute 1, 29.8 at 20, 31.7 at 40, 31.7 at 60. Page elements 335 to 345. No error or warning in the console.
- **Animals** (node, 40 minutes, four seeds): all five kinds come and go. In the picture: terns 53 to 67 % of the time, pelicans 9 to 13, dolphins 7 to 10, whale 4 to 5, flying fish 2. Longest gap 6.2 minutes (dolphins).
- **Hints and names:** in 20 minutes by hand 31 hints, "Turn left" 12 times and "Turn right" 9 times, 18 s apart at the least. "Just watch" shows none.
- **Resizing and turning** at sea, in "Just watch", in the menu, in "How to ride", on the beach and at the print, between 390x844, 844x390 and 640x360, mostly also 1280x720 or another wide window: she stays in the picture, words and buttons stay whole.
- **Shelf** with one, two and eight prints: newest first, arrow keys stop at both ends, a print opens large, "Let it go" asks once more. Of the eight, six were prints I had landed, two were copies with another date and hour.

## Not tested

- A real phone or a real turn of one; sound; pictures per second.
- Memory by the minute in a page running by itself for an hour: the hour was stepped, mostly without drawing.
- The hidden tab; full screen; pad.
- "Let it go for good" (I stopped at the question), a full shelf of 24 days, a full browser store.
- Dates on prints across midnight or on another day.
- Swiping the shelf by a real thumb: by touch I moved the row by script.
