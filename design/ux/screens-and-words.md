# Screens and words

> Quoted text is final. Inputs, sizes, states, how hints and names appear: `interaction-patterns.md`. Beach timing: `../gdd/beach-and-print.md`.

## Screens
| screen | on it | words | input | opens, closes |
|---|---|---|---|---|
| **First start** | sky `#6F86B5` to `#F7B267`, the name in ink where the 3D name will stand | after 4 s: "The sea is filling up." | none | dissolves into the title, 0.8 s |
| **Title** | the name on the horizon, the ghost riding, light held at the saved hour (first time: gold), the mark, the board with one line, one small line | "Press any key to ride" · "Touch to ride" · "Press any button to ride" | any riding input, Enter, click: that press already steers and starts the sound | control passes in 0.6 s, no cut; lines fade in 0.4 s, the name in 1.6 s |
| **Playing** | one hint or one place name | below | lean, low, menu | menu, beach |
| **Menu** | panel, sea still, surf muffled | below | arrows, Tab, stick move; Enter, Space, A press; Escape, B, Start or a press beside it go back | in 240 ms, out 160 ms; time runs up to full in 0.6 s |
| **Just watch** | nothing; the ghost rides, the light moves, no ride is recorded | none | any riding input takes the board in 0.6 s | from the menu |
| **Beach** | fire, board, her | none | any press brings the print | ride onto sand; becomes Print |
| **Print** | the print, one button, one quiet action | "One more wave" · "Save this print" | press the focused one; Escape: menu | back at sea in 1.4 s |
| **Shelf** | prints in a row, newest first; under the focused one its place, hours, date | "The shelf" · "Back" · empty: "Ride onto the sand and the day will stand here." · from 20 prints: "The shelf holds 24 days. Save a print to keep it for good." | left, right, drag; press opens | from the menu, and back |
| **Shelf print** | the print, large | "Back" · "Save this print" · "Let it go", pressed once: "Let it go for good" until focus leaves | press | back to the shelf |
| **Hidden tab** | last frame, shaded | "Take a breath." and "Any key to go on" · "Touch to go on" · "Any button to go on" | any; that press also steers | sea stops at once, sound fades 0.15 s, all saved; returns like the menu |
| **WebGL missing** | paper page `#F4E9D6`, ink words | "This sea needs WebGL 2, and this browser has it switched off. Try another browser, or turn on hardware acceleration." · context lost: "The picture went away. One moment." | "Try again" reloads | instead of First start; closes when the context returns |

**Title, first visit.** The ghost rides only Doorstep to the right, calmly: one turn, then a line, no jumps. When 4 s of that edge are left (25.5 s after the title opens) the picture, not the name, dissolves in 0.8 s back to the start of the ride; a press during it starts there. So a press always finds her on a standing face. Test: press at each second from 0 to 120: `amp` is 0.35 or more every time.

**Small title line**, the first that applies:
1. Sound was off last time: "Sound is off. Press M for sound." · "Sound is off. Touch here for sound." · pad: "Sound is off. The menu turns it on."
2. Phone upright, first two visits: "Sideways shows more of the wave."
3. First visit: "Best with sound."

**Focus order.** Title: Ride (the whole screen), small line if it acts, menu. Print: One more wave (focused), Save this print. Shelf print and menu: as listed; a menu page returns to the row it came from.

## Menu words
1. "Back to the sea"
2. "Just watch"
3. "Hold this light": "Off", "On" (the sun stays while you ride)
4. "Board": names from the riding document; hidden while there is one
5. "The shelf"
6. "Sound": "All", "Surf", "Music" · "Captions": "Off", "On"
7. "Comfort": "Lens": "Lively", "Calm" · "Low": "Hold", "Press" · "Lean": "Soft", "Even", "Quick" · "Words": "Normal", "Large" · "Hints": "On", "Off" · "Hear the hints again" · "Change keys"
8. "Full screen" (hidden where the browser has none; leaving it opens the menu)

Rows 5, 6, 7 and "Change keys" are pages; each begins with "Back".

"Change keys": "Lean left", "Lean right", "Low", "As they were". Pressed row: "Press a key". Refused key: "That one is taken."

## Phone upright and sideways
Both play. Rotation: new layout in one frame, touches let go, no pause. Upright, the name keeps its two lines, "One More" / "Wave", over 95% of the width. Lying phone: board and small line stand in one row. Place names have two lines at most.

## Hints: a friend in the water
| id | words | shows when | retires when |
|---|---|---|---|
| lean | "Turn toward the wave to climb, away to drop." + hand | 1.5 s after the first start, on a breaking face (`amp` 0.35 or more, `d` 3 to 40) | climbed and dropped 1.5 m each |
| low | "Get low at the bottom, stand up into the turn." + hand | lean retired, low third of a face | a release at load 1.4 g or more |
| tube | "It is about to throw. Stay low, stay close." + hand | curl 2 to 14 m behind, hollow 0.6 or more within 3 s | 1 s in a tube |
| fall | "Nothing lost. Watch for the hat." | 0.5 s after the first fall | shown |
| sun | "See the sun? It only moves while a wave carries you." (night: "the moon") | 4 s after the first ride or later, light not held | shown |
| pale | "Pale water is shallow. That is where a wave stands up." | 10 s without a ride, a reef in the picture | second ride |
| glide | "The backs of the swell are hills. Run down one." | 15 s in open water below 6 m/s, not sitting | 4 s above 9 m/s there |
| rip | "The dark lane beside the reef runs back out. Let it take you." | 4 s after a ride or later, **sun** already shown or the light held, a rip within 60 m | carried 40 m |
| fly | "Stand up just as you reach the lip, and you will fly." | first 12 s of a ride, from the fourth on | 0.5 s in the air |
| spin | "Lean in the air to turn. Stay low to hold the board." | 1 s after that landing | half a turn, or a 0.3 s grab |
| sand | "See the fire? Ride onto the sand when you are done." (by day "the smoke") | three rides, a beach in the picture within 250 m | first beach |
| menu | "Need a moment?" + hand | after the second ride | menu opened |
| near | "One is standing up to your left." (right, ahead of you, behind you) | 40 s without a ride, a wave breaks within 400 m in the next 20 s | never; once in 90 s |

| hand line | keys | mouse | touch | pad |
|---|---|---|---|---|
| lean | "Left and right arrows, or A and D" | "Move the mouse left or right" | "Drag a thumb left or right" | "Left stick" |
| low | "Hold Space, then let go" | "Hold the button, then let go" | "Hold a second thumb, or pull down, then let go" | "Hold A, then let go" |
| low, set to Press | "Press Space, again to stand" | "Click, again to stand" | "Tap a second thumb, again to stand" | "Press A, again to stand" |
| tube | "Hold Space" | "Hold the button" | "Hold a second thumb, or pull down" | "Hold A" |
| tube, low set to Press | "Press Space" | "Click" | "Tap a second thumb" | "Press A" |
| menu | "Escape" | "The top right corner" | "Touch the top right corner" | "Start" |

Changed keys show their new names. When two hints want to speak, the upper row does. None starts in a tube, in the air or (but for **fall**) under water. After three showings a hint retires unlearned. "Hear the hints again" brings all back.

- **tube** does not wait for the quiet between hints, and replaces another hint once that one has stood 5 s; the replaced hint does not count as shown.
- For 4 s after a wave lets go no hint begins but **fall**, and no place says its name; the next wave ends the silence.
- **lean** explains the hands and **sun** the game: 4 s of quiet are enough for their first time, the others wait 20 s.
- Nothing speaks in the first 1.5 s of play. Until **lean** has spoken once, replaced or not, only **tube**, **fall**, **sun**, **pale** and **near** may speak, and **near** then waits 10 s instead of 40.
- No place says its name in the first 2 s.

Test, first visit: press 4 s into the title. **tube** speaks 6.5 s later; low from 2 s after that: covered within 14 s of the press. Hands off: **sun** is the first hint after the wave lets go.

## Place names
- Shows when the place is within 220 m of its shore, or 9 times its height if that is more, while there is sky over it, in the middle 70% of the picture, no wave carries the rider and no hint speaks.
- The same place again after 10 minutes; 20 s between two names.
- One to three words, sentence case; no "welcome", distance or arrow. Reef names are for us and the tests; a player never reads one.
