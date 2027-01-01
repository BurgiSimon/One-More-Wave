# Interaction patterns

> Everything on screen is one of these. HTML over the canvas, one stylesheet; no words are drawn in WebGL but the name on the horizon.

## Base
| token | value |
|---|---|
| ink, paper | `#0B2430`, `#FFF6E6` (14.9:1). Vermilion is never used for controls: it belongs to the surfer and the sun |
| size `u` | `clamp(16px, 13px + 1.02vmin, 28px)`; "Large" words: 1.3 `u` |
| type | text 1 `u`, hand line and captions 0.85 `u` (14 px at least), place names 2 `u`, line height 1.35, 34 characters a line at most |
| space | 0.5 `u` steps; edges: safe area + 16 px. With "Large" words the groups of a page stand 0.7 `u` apart, not 1: the words grow, not the gaps |
| touch target | 44 x 44 px at least, 8 px between two |
| motion | in 240 ms, out 160 ms, `cubic-bezier(.2,.7,.2,1)`, 12 px of travel. Lens "Calm": opacity only |
| sound | one soft wooden tap on press, none on focus |
| focus ring | 2 px paper, 3 px away, with a 2 px ink edge outside it; only after a key or pad (`:focus-visible`) |

## Input map
| | lean | low | in the air | menu |
|---|---|---|---|---|
| keys | Left Right, A D | Space, S, Down | Up or W back flip, Down or S front flip; both are not low there, Space holds the board | Escape, P open and go back; arrows or W A S D move, held too; Enter, Space press |
| mouse | sideways from where the hand rests | either button | no flip | mark |
| touch | drag a thumb from where it came down | second thumb, or pull down 36 px | no flip | mark |
| pad | either stick, d-pad (dead zone 0.12) | A B X Y, any shoulder or trigger past 0.3 | stick or d-pad up or down past 0.6: back or front flip | Start, Select open and go back; either stick or the d-pad moves; A, any shoulder or trigger presses; B goes back |

In the air lean spins and low holds the board, on every device. A key the player chose for lean or low never flips. In a menu such a key does what it does at sea: lean left and right move, low presses, once however long it is held; the arrows stay what they are.

**"Low: Press".** The first press of a low key or button gets low, the next stands her up, in the air as on the water. So Down and S, pressed in the air while she is low, stand her up; once she stands they flip her forward again. Up and W flip back at any time, and the stick or d-pad of the pad flips both ways at any time. "How to ride" says it: "Up arrow or W, down arrow or S once she stands".

**The pad goes** (empty battery, plug pulled): what it held is let go, she stands up and rides on hands off; words speak of keys or touch again. No menu opens: nothing is lost by waiting. Of several pads one with the usual buttons comes before a wheel or a headset, then the one with a button down, then the one that rode last.

M: sound off and on. F: full screen. Words follow the device used last, also mid-sentence; a mouse counts after a click or 40 px in 0.5 s. When the window loses focus every key is let go. A press that closed a screen steers, but **low** counts only from its next press.

## The mark
Two small lines of swell, paper with a 1 px ink edge, top right, 44 px drawn, 72 x 72 px live. Seen on the title, for the first 6 s of play, for 4 s after 3 s without input, and as long as a hint speaks of it. The corner works while it is hidden. Name for readers: "Menu".

## Button
At most one filled button per screen.

| state | filled | quiet (text) |
|---|---|---|
| rest | paper fill, ink words, board shape (radius 50%/50%), 2 px ink edge at 25% | words on the panel or shade, no edge |
| hover | grows to 1.03 | 2 px underline |
| focus | ring | ring |
| pressed | 0.97, 80 ms | 80% opacity |
| busy | words change ("Saving"), presses ignored | same |
| answered | says what it did for 3 s, or until focus leaves ("Saved", "You will hear them again"); read out | same |

**The board** starts the ride, on the title only: a longboard of paper, nose to the right, ink words in Young Serif, pinline and shadow, tilted 2°. 3.3 `u` high, 56 px at least. It bobs 1.5 px and .7°; the target does not move. Calm lens: level and still. It lies on the side of the name.

Height 3 `u` (48 px at least), side padding 1.7 of the letter size. In the panel a button is as wide as the panel: the whole row acts, not only its words. Acts on release over it, once: a held Enter does not press again. A button that cannot be used is not shown. A step that loses something asks by changing its own words, never with a dialog.

## Slider
Row 48 px: name left, track 4 px, thumb 28 px, value right in words ("Off", "10" to "100"). Steps of 10. Drag anywhere in the row; Left and Right, A and D one step, held 400 ms then 8 a second; Home, End. Works while dragging: a sample of the sound plays at the new level, 300 ms apart at most. `role="slider"` with `aria-valuetext`.

## Choice row
Row 48 px: name left, 2 to 4 values right, all visible (narrow: below the name). Chosen: full opacity and a 3 px underline; others 72% (5.2:1 on the panel). Left and Right move and choose at once, no wrap. A touch or click beside the values takes the next one, after the last the first. `radiogroup` of `radio`. Nothing to confirm. A value that explains nothing by its name has one quiet line under the row, for the chosen value only; its letters stand 3 to 4 px clear of the underline, normal and Large.

## Panel
Ink at 82%, square corners, `min(560px, 100vw)` at the right edge, full height; upright phone: whole screen. Rows scroll, focused row 1 row from the edge; "Back" does not scroll away. While more follows below, the last row fades and a small arrow points down. Upright phone: "Back" bottom left, the cross bottom right, the rows gathered above them. `role="dialog"`, focus stays inside and returns to where it was. Back goes one page up, then closes. The mark becomes a cross.

## Shade: words over the picture
Paper words with ink around them that is only as strong as it must be. Nobody should see a box on the water.
- `G` = 95th percentile grey (0 to 255) of the finished picture behind the words, from a 32 x 18 copy read without waiting, 4 times a second. No reading: `G = 255`.
- `alpha = clamp((G - 112) / (G - 33), 0.12, 0.65)`, eased over 0.3 s. White water: 0.64, gold sky `#F7B267`: 0.50, night: 0.12. Always 4.5:1.
- Most of it is a halo that hugs the letters (six text shadows, 0.12 to 0.7 em, strength `alpha / 0.65`). The rest is a wide soft oval, words + 4 `u`, at 0.35 `alpha`.
- Measured right next to the letters with `node tools/probe/words.mjs`: 7:1 or more in the worst 1% at gold and at noon.

## Hint
Where she is not. Low at the right, or at the left while she stands right of the middle (from 51% on); there the letters themselves reach the margin, so that both ends of her board stay free. The block stands in the lowest 24% and grows upward where that does not hold it (a window 360 high, Large), so the line about the keys is never cut. With touch at the top, away from thumbs, on the side where the sun is not; upright at the top in the middle. Where a hint and a caption do not fit side by side in the low row (less than 27.2 `u` between the margins: 400 x 225, 480 x 480, with Large 568 x 320 and 700 x 700) at the top as with touch. A window that changes its shape has its words laid out anew in the next frame. Measured over nine games, all hints: never over her nor closer than 8 px, from 640 x 360 to 1920 x 1080 (with the limit at 55% and the letters centred in their box 4.6% of the time at 640 x 360, 1.4% at 1280 x 720). The shade goes with the words. One sentence, hand line 0.4 `u` below. Shade behind. In 400 ms, out 600 ms. Time on screen: 2 s + 0.45 s a word, from 5 to 9 s; once the thing is done 1.5 s more; once its moment has been over for 1 s it goes, but not before 0.8 s + 0.25 s a word. New words wait until the old ones have faded: no sentence changes its place or its words while it can be seen. 20 s of quiet between hints (4 s before the first **lean**, **glide**, **sun** and **home**), 45 s before the same one. Three do not wait: **fall** cuts in at once; **tube** and **sand** replace another hint once that one has stood 5 s or its own reading time (0.8 s + 0.25 s a word), whichever is later, and the replaced hint does not count as shown. `role="status"`. It never takes a press.

## Place name
2 `u`, in the sky over the place, 6% of the height above its top; follows it with a 0.25 s lag, stays inside the margins and out of the corner of the mark (76 px). 0.8 s in, 4 s, 1.2 s out. Out of the picture for 0.3 s, or a wave takes her: 1.2 s out, where it stands, but not before it could be read: 0.8 s + 0.25 s a word from when it is half there. A hint sends it away at once. Ink or paper is chosen as it appears: paper if the brightest luminance behind it is 0.27 or less; else ink if the darkest is 0.15 or more; else paper with a shade. That choice is for the whole showing: no name turns from dark to light while it is read. The sky is read again 4 times a second: paper that no longer stands out gets its shade; ink over something dark, like the crown of a palm, gets a light of paper close around the letters, from luminance 0.25 on, whole at 0.15. Always 3:1. `role="status"`.

## Caption
Like a hint, 0.85 `u`, in the lower corner on the other side (at the top: under the hint; with no hint at that height on the side of the last one, 24 px or more from the edge in every window). 3 s, one at a time, 6 s before the same one. Waves break all the time: each is told once, only while no wave carries her, 20 s apart. Form: what, then where: "Bell to the left". Where: within 35 degrees "ahead", past 145 "behind you", else "to the left", "to the right".

## Saving without notices
No notice, spinner or "saved" sign appears by itself.
- Settings: on change. Ride: at its end. Hour and place: every 10 s while the light moves, and when the tab is hidden. Print: the moment she is on the sand.
- A picture the player asked for answers in its own button: "Save this print", "Saving", "Saved" (3 s, or until focus leaves). If the browser refuses: "Press and hold the print".
- Storage full or missing: play goes on from memory. The shelf then says: "This browser does not keep days. Save a print to keep it."

| key | holds |
|---|---|
| `omw.settings` | menu choices, changed keys |
| `omw.visits` | how often the game was opened, for the small line on the title |
| `omw.her` | her hair and skin, drawn once |
| `omw.picture` | how fine the picture is on this machine |
| `omw.hints` | retired hints, times shown |
| `omw.day` | hour, position, the day's rides |
| `omw.shelf` | prints, newest first |

Each has a version number; an unknown or broken entry is put aside as `<key>.old`, never a crash.
