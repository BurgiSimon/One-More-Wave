# Boards, held light, giants, gamepad: what nobody had tried

Tester: an AI tester (boards-giants), playing by pictures and key presses; it can find faults, it cannot say whether the game feels good

- Build: commit 5ade692, the frozen one-file page. About 90 minutes, windows of 480 x 270 to 1280 x 720, seed 5.
- Pictures: `qa/proof/v-boards-giants-<nr>.png` (called "bg-nr" here). The pictures and logs lay in a temporary folder and are not in the repository. D steers to her right, A to her left.
- The game was stepped by a script (`?manual=1`), most steps without drawing them. Where that could make a fault by itself, it is said.
- Giants were reached by a script that steers with the ordinary keys and knows place and time of the tall line. Whether a person would find them unaided is not shown by this.

## Answer

| Question | Result |
|---|---|
| Fish and Log | Both ride, tube, jump and fall without a fault of their own. They differ the way the menu says: 90 degrees standing take Fish 1.1, Egg 1.2, Log 1.45 s; from full speed down to 9 m/s they glide about 30, 42 and 54 m. Fish and Egg are close in turning (0.1 s), far apart in the glide |
| "Hold this light" | Holds at 10, 18.2 and 22 h: hour and sun stood still for 48 s, 30 of them carried by a wave (at most 7 minutes of game time run on while it eases out). Same on the sand, on the print ("Morning", "Gold", "Night"), after "One more wave" and on the next visit |
| Five giants | All five found, mounted and ridden in the tube. By day and at dusk the hill is different from about 20 s before it breaks (150 m): broad, dark, no white; unmistakable from about 14 s (100 m). Farther out nothing marks it. At night I could not tell Thunderhead from other swells 12 to 18 s before. Two faults: findings 1 and 2 |
| Gamepad (scripted) | Everything asked for works: stick with dead zone, right stick, cross, low on A, B, LT, RB, tube, flip with the stick, Start and Select, menu by cross and stick, choosing Fish, B back, landing, "One more wave" with A, unplugging in a turn (she lets go and rides on, words go back to keys), plugging in again. Words follow the pad |

Good to look at: bg-good-far, bg-good-hold, bg-good-beach, bg-good-pad, bg-good-log, bg-good-fish-fall.

## Findings

1. **S2. On a giant the eye loses her for 1 to 2 seconds.** Story water-005 asks that "the eye never loses her". Two cases:
   - Old Mountain, 13 h, in the tube, standing, A held (up the wall): the eye goes through the wall and shows the wave from outside with sky below it, once for about 0.3 s and once for about 1.1 s. Repeated with every picture drawn, same result. bg-1
   - Thunderhead, 22 h, from the tube, D held (out through the curtain) for 4.5 s: she is behind white water from 115.8 to about 117.9 s, about 2 s. bg-2
   - The same climb on Grandfather and The Attic did not show it. Probably `src/lens/lens.ts`.
2. **S3. With a giant right ahead the words send her elsewhere.** "Turn right. The next one comes from there." 16 and 13 s before Cathedral, "Turn left ..." 15 s before Old Mountain, "Turn right ..." 10 s before The Attic, "No wave? ..." 18 to 14 s before Thunderhead. The goal leaves giants out on purpose; the words then deny what stands in the picture. Expected: silence. bg-3
3. **S4. A hint about flying on the giant's face.** Cathedral, 87 to 90 s: "Next time you fly, lean to turn" comes about 34 s after the last hop, just before the tube, and the tube's own hint has to wait for it. bg-4
4. **S4. At night the glow behind the board begins with a straight edge**, a pale rectangle round the tail. Clear when pictures are skipped, softer but still there after 45 pictures drawn one by one. bg-5, bg-5b
5. **S4. Noon clouds are cut by straight seams**, like slices of a fan; weaker at 1280 x 720 than at 640 x 360. bg-6

Seen again, already known: "Nothing lost. Watch for the hat." still stands about 5 s after a fall, when she rides again (Fish and Log); the blue streaks of dolphins at night are rows of beads.

## Not tested

- A fall under water on a giant: seven tries on four of them (standing still, climbing, through the curtain), she slid down or came out every time.
- A real gamepad, vibration, a pad that is not "standard", two pads.
- Finding a giant without knowing where it is; the giants at other hours than one each (Grandfather gold, Cathedral noon, The Attic dusk, Old Mountain midday, Thunderhead night).
- Giants on Fish and Log; the boards on a phone; sound.
- "Hold this light" longer than one ride and one beach; Palm Cay Sand and Long Sand with it.
