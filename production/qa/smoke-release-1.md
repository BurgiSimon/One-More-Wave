# Smoke check: release 2.1.0

- **Date**: 2027-01-01
- **Commit**: c41649e3be52010b44ba6f91a662acffa5480bee7c3c1712b87ed856539166f5, as one frozen file
- **Who**: an AI tester. It presses keys, moves a mouse and sets thumbs on the page through a script, reads numbers and looks at pictures. It cannot say how the game feels.
- **Machine**: 4 cores, **no graphics card**, Chromium with software drawing, shared with other testers (load 12 to 26 most of the time)
- **Points**: "Smoke test" in `qa-plan-release-1.md`

## Verdict: PASS WITH WARNINGS

None of the seven points failed; six of them passed in all three windows. That is a smoke test and no release: on the same day another tester found this very build flashing over the limit (`findings-release-1.md`, "The release candidate"), so it was not released as it stood. Of the first point one half is open: the page opens on the title without an error, but whether it does so in 3 seconds on a slow machine could not be checked here. That half is about speed and is advisory. The second warning: two browser tests ran out of time on this busy machine and passed only with longer limits.

## The seven points

Passed means: seen or measured in that window. All runs used real key, mouse and touch events. Except where "real time" is written, the sea was moved step by step, because this machine draws too slowly to play live.

| Point | 1280 x 720, keys and mouse | 390 x 844, touch | 844 x 390, touch |
|---|---|---|---|
| 1a. Opens on the title without an error | **Passed.** Opened as a visitor does, in real time. Name, sun in the O, rider and "Press any key to ride" are there. No error and no warning in the console | **Passed.** The same, with "Touch to ride" | **Passed**, by the name of the scene only: this picture was taken but not looked at |
| 1b. In 3 s on a slow machine | **Not checked.** The evening with the name on it was painted after 0.5 s. The moving title stood after 36 s | **Not checked.** 0.5 s and 23 s | **Not checked.** 0.5 s and 29 s |
| 2. Any press starts the ride on a standing face, but for the exceptions | **Passed.** 10 of 10 starts: G, D, 5, left arrow, Enter, Space, a click on the sea, a click on the words, the right button, A on a made-up pad. Ten seeds, 1 to 25 s after the title began. Tab, Caps Lock, both Shifts, Ctrl, Alt, M, F, F1 to F4, F6 to F10 and F12 left the title alone. M turned the sound off and on, F the full screen. Escape, P and the made-up pad's Start opened the menu and closed it again | **Passed.** 4 of 4 starts: a tap on the sea, on the words, high in the sky, and two thumbs. The mark in the corner opened the menu, "Back to the sea" closed it | **Passed.** The same four starts, the same menu |
| 3. Leaning steers, low speeds up or stalls, a jump lands | **Passed**, with keys and again with the mouse. Leaning for half a second turned her 12° right and 17° left; let go, she stood straight. Hands off she made 11 m/s, after low turns at the foot of the wave up to 15. Low and still: from 11.4 down to 7.6 m/s, and the tube closed over her after 6.5 s. Two jumps of 1.0 to 1.1 s each time, all landed on the wave | **Passed**, low with a second thumb. 12° and 17°; 11 to 15 m/s; 11.4 down to 7.6 m/s; tube after 6.5 s; two jumps of 1.1 and 1.2 s, both landed | **Passed**, low by pulling the thumb down. 12° and 18°; 11 to 15 m/s; 11.4 down to 7.6 m/s; tube after 6.5 s; two jumps of 1.2 s, both landed |
| 4. The sun moves on a wave and stands still off it | **Passed.** On the wave the evening went on by 45 s for each second ridden (hour 17.150 to 17.614 over two rides). Then she sat for 60 s: the hour did not change, not even in its last digit | **Passed.** The same: 45 s a second, then 60 s without any change | **Passed.** The same |
| 5. Sand gives fire and print, one press leads back to sea | **Passed.** Ashore at Gull Sand after 5 s, fire and board beside her, the print of Gull Island about 8 s later. Space on "One more wave": at sea again, and hands off the next wave carried her after 8 s | **Passed.** The same with a tap on "One more wave" | **Passed.** The same with a tap on "One more wave" |
| 6. Reload goes on with the same evening, the print is on the shelf | **Passed.** Hour 17.531003 before and after the reload, the one ride of the day still there. After the beach and a second reload the shelf showed "Gull Island, Gold, 1 January 2027". A reload in real time went on from its hour too | **Passed.** The same numbers, the same shelf | **Passed.** The same numbers, the same shelf |
| 7. At most 90 draw calls and 700 KB compressed | **Passed.** 45 draw calls at most, 28 to 33 at sea | **Passed.** 44 at most | **Passed.** 46 at most |

How some of it was done:

- **Point 2, "a standing face".** At every press she was on a face, 14 to 20 m ahead of the breaking part. The wave carried her within 0.8 s, and hands off she did not fall in the next 5 s.
- **Point 3, the jump.** The first hands of the script were clumsy: in four runs they flew only off the back of a wave or not at all, and never fell. Hands that stay low until she climbs fast jumped in every run since, two jumps in each of four.
- **Point 5, the way to the beach.** The run began 45 m before the sand, with an option in the address. She was not steered there all the way from the first wave.
- **Point 5, the press.** On the print the press belongs to the button. A tap on the paper itself does nothing. That is how it is designed.
- **Point 7, draw calls.** Every call that reached WebGL was counted in 25 pictures a window: title, ride, one minute at sea, and the sand and the print at Gull Sand, Long Sand and Palm Cay, also by night. The game's own counter said the same each time.
- **Point 7, size.** The one file is 469,663 bytes after `gzip -9`. The folder from `npm run build` is 468,159 bytes, all files together. The picture for shared links comes on top when the page is published; the game never loads it.

## Automated checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` | no errors |
| `npm run build` | built, no errors |
| Browser tests (`npx playwright test`), one at a time | 40 of 42 passed. Two ran out of time: the one that lands on a beach (limit 90 s) and the one that measures the buttons on a small phone (limit 30 s). No check in them found a wrong value |
| The same two, once more with the same limits | ran out of time again, at a later step than before |
| The same two with longer limits, nothing else changed | both passed, in 72 s and 33 s |
| Unit tests | not run here. Reported green by GitHub's machine for commit f2cf1fb, which has the same game sources |

## Not checked, and why

- **3 seconds on a slow machine.** Here the processor does the work of the graphics card. That is not "a slow machine" in the sense of the point, and the 23 to 36 s above say nothing about one. It needs an ordinary old laptop or phone.
- **A real pad, a real phone, Safari and Firefox.** The pad was made up by a script. The touches came from Chromium on this machine.
- **F5 and F11.** They belong to the browser and were not pressed.
- **Sound by ear, and pictures per second.**

## Found on the way

One small thing, S4. A reload in the middle of a ride keeps the hour but loses that ride. If it was the only one of the day, the next landing gives no print and the shelf stays empty. Seen three times out of three (seeds 7, 5 and 3, after 15 to 20 s of riding). A ride that was over before the reload is kept.
