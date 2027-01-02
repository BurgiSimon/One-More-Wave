# Screens and words

> Quoted text is final. Inputs, sizes, states, how hints and names appear: `interaction-patterns.md`. Beach timing: `../gdd/beach-and-print.md`.

## Screens
| screen | on it | words | input | opens, closes |
|---|---|---|---|---|
| **First start** | sky `#6F86B5` to `#F7B267`, the name in ink where the 3D name will stand | after 4 s: "The sea is filling up." · without JavaScript, at once and for good: "This sea needs JavaScript." | none | dissolves into the title, 0.8 s |
| **Title** | the name on the horizon, the ghost riding, light held at the saved hour (first time: gold), the mark, the board with one line, one small line | "Press any key to ride" · "Touch to ride" · "Press any button to ride" | any riding input, Enter, click: that press already steers and starts the sound | control passes in 0.6 s, no cut; lines fade in 0.4 s, the name in 1.6 s |
| **Playing** | one hint or one place name | below | lean, low, menu | menu, beach |
| **Menu** | panel, sea still, surf muffled | below | arrows, W A S D, Tab, stick move; Enter, Space, A press; Escape, B, Start or a press beside it go back | in 240 ms, out 160 ms; time runs up to full in 0.6 s |
| **Just watch** | nothing; the ghost rides, the light moves, no ride is recorded | none | any riding input takes the board in 0.6 s | from the menu |
| **Beach** | fire, board, her | none | any press brings the print | ride onto sand; becomes Print |
| **Print** | the print, one button, one quiet action | "One more wave" · "Save this print" | press the focused one; Escape: menu | back at sea in 1.4 s |
| **Shelf** | prints in a row, newest first; under the focused one its place, hours, date | "The shelf" · "Back" · empty: "Ride onto the sand and the day will stand here." · from 20 prints: "The shelf holds 24 days. Save a print to keep it for good." | left, right, drag; press opens; the chosen one stays chosen, in the middle, when the window changes its shape | from the menu, and back |
| **Shelf print** | the print, large | "Back" · "Save this print" · "Let it go", pressed once: "Let it go for good" until focus leaves | press | back to the shelf |
| **Hidden tab** | last frame, shaded | "Take a breath." and "Any key to go on" · "Touch to go on" · "Any button to go on" | any; that press also steers | sea stops at once, sound fades 0.15 s, all saved; returns like the menu |
| **WebGL missing** | paper page `#F4E9D6`, ink words | "This sea needs WebGL 2, and this browser has it switched off. Try another browser, or turn on hardware acceleration." · context lost: "The picture went away. One moment." | "Try again" reloads | instead of First start; closes when the context returns |

**Title, first visit.** The ghost rides only Doorstep to the right, calmly: one turn, then a line, no jumps. When 4 s of that edge are left (25.5 s after the title opens) the picture, not the name, dissolves in 0.8 s back to the start of the ride; a press during it starts there. So a press always finds her on a standing face. Test: press at each second from 0 to 120: `amp` is 0.35 or more every time.

**Small title line**, the first that applies:
1. Sound was off last time: "Sound is off. Press M for sound." · "Sound is off. Touch here for sound." · pad: "Sound is off. The menu turns it on."
2. First visit: "Some waves bring flickering light. Best with sound." · phone upright: "Some waves bring flickering light. Best held sideways." (decision 97)
3. Phone upright, second visit: "Sideways shows more of the wave."

**Focus order.** Title: Ride (the whole screen), small line if it acts, menu. Print: One more wave (focused), Save this print. Shelf print and menu: as listed, "Back" first; a menu page returns to the row it came from.

## Menu words
1. "Back to the sea"
2. "Just watch"
3. "Hold this light": "Off", "On", under it "The sun stays where it is, however long you ride."
4. "Board": names from the riding document, under them what the chosen one is like: "Round and easy. A bit of everything." · "Short and quick to turn." · "Long and slow to turn, and she runs on."
5. "How to ride": the list below · "Hear the hints again", pressed: "You will hear them again" for 3 s · "Hints": "On", "Off" · "Change keys"
6. "The shelf", under it "Days that ended on a beach, as prints."
7. "Sound": "All", "Surf", "Music" · "Captions": "Off", "On"
8. "Comfort": "Lens": "Lively", "Calm" ("It leans and looks around with her." · "It stays level, and turns slowly.") · "Low": "Hold", "Press" ("Low for as long as you hold." · "One press goes low, the next stands up.") · "Lean": "Soft", "Even", "Quick" · "Words": "Normal", "Large"
9. "Full screen" (hidden where the browser has none; leaving it opens the menu)

Rows 5 to 8 and "Change keys" are pages; "Back" stays in sight on each.

**The quiet lines.** Only a row whose words tell a stranger nothing has one, of eleven words at most. A choice explains the value that is chosen, not the others.

**How to ride** lists what she does and which hand does it, for the device used last: "Lean left", "Lean right" (touch and pad: "Lean"), "Get low", with keys also "Or by mouse", then "Gain speed": "Get low, stand up, and again" · "Catch a wave": "Get low, stand up as it comes" · "In the air": "Lean to spin, stay low to grab", with keys and mouse "Lean to spin, hold Space or a mouse button to grab" (there S and the down arrow flip her; with low set to Press the first sentence is true again) · keys and pad "Flip in the air" ("Up arrow or W, down arrow or S"; low set to Press: "Up arrow or W, down arrow or S once she stands") · "End the day": "Ride onto the sand by a fire" · "Menu" · keys "Sound", "Full screen". Changed keys show their new names.

"Change keys": "Lean left", "Lean right", "Low", "As they were". Pressed row: "Press a key". Refused key: "That one is taken." A phone without a keyboard does not show it.

## Phone upright and sideways
Both play. Rotation: new layout in one frame, no pause; a thumb that stays down steers on, from where it lies then, and a low that is held stays held. Upright, the name keeps its two lines, "One More" / "Wave", over 95% of the width. Lying phone: board and small line stand in one row; the board keeps its width, the small line breaks beside it (it goes below only in windows too narrow for one word of it, where the board then covers part of the name). Place names have two lines at most. Upright, "Back" and the cross of the menu stand at the foot, under the thumb, and the rows gather above them, "Back to the sea" and "Just watch" nearest to it. Lying, in every window, the two buttons of the print stand on the sand left of her, in two lines where that is narrow: she and the fire keep the middle, the print the right. Upright the print hangs down to the sand she sits on, 75% of the height at least, the buttons under it.

## Hints: a friend in the water
The upper row speaks first.

| id | words | begins when | its moment lasts while | retires when |
|---|---|---|---|---|
| lean | "Turn toward the wave to climb, away to drop." + hand | 1.5 s after the first start, on a breaking face (`amp` 0.35 or more, `d` 3 to 40) | on a face | climbed and dropped 1.5 m each |
| low | "Get low at the bottom, stand up into the turn." + hand | lean retired, low third of a face, not low already | on a face, outside a tube | a release at load 1.4 g or more, or 0.3 s low at the bottom and then up into the climb |
| tube | "It is about to throw. Stay low, stay close." + hand | curl 2 to 14 m behind, hollow 0.6 or more within 3 s, she is no more than 3 m behind the crest | that is so, or she is covered; behind the crest or off the wave it is **gone** | 1 s in a tube |
| fall | "Nothing lost. The sea brings you back, hat first." | 0.5 s after the first fall | under water | shown |
| sand | "See the fire? Ride onto the sand when you are done for today." (by day "the smoke") | free, one ride, a beach that looks at her in the picture within 250 m | that is so | first beach |
| glide | "No wave? Get low, stand up, and again. She runs." + hand of low | free, 5 s on open water; later 8 s there below 10 m/s | free, not just off a beach (70 m) | two pushes of her own there, then 3 s above 11 m/s |
| sun | in the picture: "See the sun? It only moves while a wave carries you." (night: "the moon"); not in it: "The sun stands still now. It only moves while a wave carries you." (night: "The night stands still now. It only moves on while a wave carries you.") | free, one ride, 4 s without a wave, **glide** has spoken, light not held | free; after "See": the disc is in the picture; gone as soon as a wave has her | shown |
| pale | "Pale water is shallow. That is where a wave stands up." (sun under 15°, when it is hardly paler: "White water marks a reef. The next wave stands up there.") | free, 10 s without a ride, **glide** has spoken, sun above 3°, a reef in the picture | that is so | second ride |
| rip | "The dark lane beside the reef runs back out. Turn with it, let go." | free, **sun** shown or the light held, sun above 3°, the lane in the picture within 90 m | that is so | carried 40 m |
| fly | "Stand up just as you reach the lip, and you will fly." | first 12 s of a ride, from the fourth on | the ride | 0.5 s in the air |
| spin | "Next time you fly, lean to turn. Stay low to hold the board." + hand of tube | 1 to 4 s after a flight, still on the face | the ride | half a turn, or a 0.3 s grab |
| home | "The sun is down. Done for today? A fire waits to your left." (right, ahead of you, behind you: the nearest) | free, one ride, sun below -1°, light not held | free | shown, or first beach |
| near | "Turn round. The next one comes from behind you." ("Turn left. The next one comes from there.", right) | free, 5 s without a ride (12 s from the twelfth ride on), she meets one from in front within 12 s (after 30 s without a ride: 45 s), it lies more than 60° off her nose and on the same side in the picture, no wave draws her, she is not on her way to a beach | all of that is so and the way still leads there (a little past straight behind her both do); else it is **gone** | never; every 18 s, from the fourth time in one search on once a minute |
| wake | "Here comes a wave. Get low, stand up, and it carries you." + hand of low | a wave will stand up where she is in 4.5 to 10 s, and she has sat for 4 s; or, **glide** has spoken, in her first twelve rides, 5 s without one: she glides, has not pushed since the last, and it comes from within 60° of her nose | the wave is still to come; once she pushes or rides it is **gone** | never; twice at most until she pushes or rides, 30 s apart |
| reach | "Rested? A wave is not far. Get low and stand up, a few times." + hand of low | she has sat for 40 s and nobody has said a word to her in that time; running at 8.5 m/s she would meet an ordinary wave within 20 s | that is so, or she is up; on a wave it is **gone** | never; once while she sits |
| menu | "Need a moment?" + hand | free, two rides, 4 s without a wave | free | shown, or menu opened |

*Free*: she is on the board, no wave carries her, no lip covers her.

| hand line | keys | mouse | touch | pad |
|---|---|---|---|---|
| lean | "Left and right arrows, or A and D" | "Move the mouse left or right" | "Drag a thumb left or right" | "Left stick" |
| low | "Hold Space, then let go" | "Hold the button, then let go" | "Hold a second thumb, or pull down, then let go" | "Hold A, then let go" |
| low, set to Press | "Press Space, again to stand" | "Click, again to stand" | "Tap a second thumb, again to stand" | "Press A, again to stand" |
| tube | "Hold Space" | "Hold the button" | "Hold a second thumb, or pull down" | "Hold A" |
| tube, low set to Press | "Press Space" | "Click" | "Tap a second thumb" | "Press A" |
| menu | "Escape" | "The top right corner" | "Touch the top right corner" | "Start" |

Changed keys show their new names. When two hints want to speak, the upper row does. None starts in a tube, in the air or (but for **fall**) under water. After three showings a hint retires unlearned. "Hear the hints again" brings all back.

- **A hint ends with its moment.** When what it speaks of has been over for 1 s it goes, but never before it could be read: 0.8 s + 0.25 s a word. What it points at (**sand**, **pale**, **rip**) must have been in the picture for 0.5 s before it begins.
- **Nobody reads in haste.** Another hint fades for 0.6 s before the next is seen: the next one's time begins there. What is of use only now replaces another after 5 s, or once that could be read, whichever is later.
- **What has become untrue goes at once.** *Gone* in the table: after 0.3 s, as soon as its first sentence could be read ("Turn left": 1.3 s). A way to turn that is no longer the way is worse than silence. On a beach, in the print and in "Just watch" whatever stood is over; it does not come back with "One more wave".
- **tube**, **sand** and **spin** are of use only in their moment. They wait neither for the quiet nor for the name of a place, and replace another hint; the replaced hint does not count as shown. So nobody passes a fire in silence who has not been on a beach yet.
- **home** says it once more, as the sun goes down: the way to the nearest fire.
- **glide** is the first thing said on open water. **sun** and **pale** wait for it. **near** follows it, before **sun**: which way to face is what somebody new needs first (a stranger looks after the wave that has gone).
- For 4 s after a wave lets go no hint begins but **fall**, and no place says its name; the next wave ends the silence.
- **lean** explains the hands, **glide** the open water, **sun** the game, **home** the end: 4 s of quiet are enough for their first time, the others wait 20 s.
- Nothing speaks in the first 1.5 s of play. Until **lean** has spoken once, replaced or not, **low**, **rip**, **fly**, **spin** and **menu** are silent.
- **near** always names the place in *front* of the next ordinary wave, never the back of one that has passed, and never a giant. Left is left for the board and in the picture: while the lens still turns and the two differ, it is silent. A wave in front of her has no **near**: "Straight ahead. The next one comes toward you" made a newcomer wait, and it rolled under her. There **wake** says what to do.
- Whoever sits is left in peace, but for **wake** and **reach**, together twice at most until she pushes. No wave takes who sits (`riding.md`, rule 14), so the sea has to say it, in time: from rest one push 3 to 10 s before the wave takes her in 7 of 10 cases, in the last second in half, and the next ones after it have nearly all of the rest (68 of 71 are carried within 25 s of the first word). Hands off, gliding, 45 of 100 are taken, with one push 95.
- **reach** is for the places where no wave stands up: 80 of 255 sat there for 110 s while swells rolled under them, and heard nothing, nearly all put there by a ride that ended inside the reefs. From such a place one push alone has a wave carry her within 25 s in half the cases (17 of 35), three in 66 of 74, and 69 if she heeds the **wake** that may follow: so it says "a few times". Where nothing comes within 20 s of running it says nothing.
- **fall** says who does the work. "Watch for the hat" sounded to two newcomers like a task: they thought they had to fetch it.
- The mark is seen for as long as **menu** speaks of it.
- No place says its name in the first 2 s.

Test, what is true: a player who does what the words say, 8 minutes in three seas: **near** is untrue for 2 of 8 s (before: 15 of 37); all players of the probe, 4 minutes each: for 9 of 42 s (before: 91 of 166), all hints together 7% of their time (before: 18%), as many as before: two to three a minute. First visit: press 4 s into the title. **tube** speaks 6.5 s later; low from 2 s after that: covered within 14 s of the press. Hands off: **glide** is the first hint after the wave lets go. Every beach, from its sea side, at 8, 13, 17.8 and 22 h: **sand** speaks within 2.5 s. By numbers: `node tools/probe/hints.mjs`.

## Place names
- Shows when the place is within 220 m of its shore, or 9 times its height if that is more, and has stood in the middle 70% of the picture for 0.6 s with sky over it, while no wave carries the rider and no hint speaks.
- It leaves with its place: 0.3 s after that has gone out of the picture the name fades. It never lies on the mark.
- The same place again after 10 minutes; 20 s between two names.
- One to three words, sentence case; no "welcome", distance or arrow. Reef names are for us and the tests; a player never reads one.
