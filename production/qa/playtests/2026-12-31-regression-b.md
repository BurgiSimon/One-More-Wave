# Regression b: findings QA-18 to QA-35 again

Tester: an AI tester (regression-b), playing by pictures and key presses; it can find faults, it cannot say whether the game feels good

- Build: commit 5ade692, the frozen one-file page (sha256 67901d1f...).
- "Lab" means a page I built from the same sources that lets me set her down at a place; "node" means the sources run without a picture. Everything else is the frozen page.
- Pictures: `qa/proof/v-regression-b-<nr>.png` (called "b-nr" here). The pictures and logs lay in a temporary folder and are not in the repository. Keys: D steers right, A left.
- The machine was busy (load 5 to 7) and has no graphics card. Pictures per second were not judged.

## The old findings

| Id | Now | What I did and saw |
|----|-----|--------------------|
| QA-18 | gone | Touch at 390x844 and 844x390: a tap anywhere on a menu row works. Upright, Back is at the bottom. Lying, a faded row and a chevron show that the page goes on. Remark: lying, Back is still at the top. |
| QA-19 | better | Ordinary passing of Long Head: fine. Steering on into the rock (lab): the eye was inside the ground for 0.73 s, a flat dark face over about 60 % of the picture (b-3, b-3-sheet). Node, 25 s steering at each island from every side: Old Lamp 0 s, Long Head 1.5 s of 1096, The Sisters 8.7 of 1195, The Eye 5.9 of 1793. |
| QA-20 | gone | Four falls beside Long Head and Gull Island: water and sea floor all round, no slab, no sky below. |
| QA-21 | gone | Moored boat at Palm Cay (seed 8): pushed aside 5.5 m from its middle. Buoy, seed 3, twice: passes at 4.2 and 1.5 m, no overlap. Not tried: bow and stern of an anchored boat. |
| QA-22 | better | Four take-offs (seeds 5, 7, 12): her body is never in the water. In white water one picture shows only the tail of the board, beside a block of foam with straight edges (seed 12, noon, about t 11.4; b-22). |
| QA-23 | gone | Lab, behind the crest at three reefs, hours 12, 17.3 and 19.3: no stripe (b-23, pictures 010 to 017). In the frozen page I did not get behind a crest: three tries over the lip all landed on the face again. |
| QA-24 | better | The Eye: thin broken foam line, no plate. Long Sand and Gull Sand: lace, no spikes, no bowl. Rest: the fire's light on night water is still a few hard orange bars (b-24). |
| QA-25 | better | At 844x390, 667x375, 640x360 and 1280x720 the buttons stand beside her; at the two smallest the oval touches her hat, without a print her elbow (b-25, b-25c). At 390x844 the print hides her and half the fire, at 600x600 her and the whole fire (b-25b). |
| QA-26 | better | "Just watch", drawing swallowed: 4.3 to 4.9 ms processor time a picture at 1280x720, 3.2 to 3.8 on a phone page (budget 5, was 7.0). By the clock the middle picture took 4.7 to 6.0 ms, on a busy machine and with my reading of the state included. |
| QA-27 | gone | Same page, sampled: 103 to 163 KB a picture (budget 200, was 2100). |
| QA-28 | better | Governor in node: steady screens of 30 to 144 Hz never lose quality. Pictures 10 % uneven at 30 or 50 Hz, or more than half late at the start: still 2.1 to 10.3 s of false alarm. First step after 0.4 s at 33 ms pictures, but 2.0 s at 20 ms and 1.5 s at 25 ms. |
| QA-29 | gone | Surf, Music and All set to 0 in the menu: 40 dB down after 55 to 61 ms, 78 dB or more at 0.1 s. Read from the page's own gains, not heard. |
| QA-30 | gone | Chosen in the menu, 1.2 s of full lean: Soft 0.75, Quick 1.20 times Even standing; 0.76 and 1.19 low. |
| QA-31 | gone | Three turns of the phone in a ride: the first picture is whole, the resting thumb steers on (b-31). |
| QA-32 | gone | "Hear the hints again" answers, "Sound is off" has a dark halo, the smallest word on the print is about 14 px at 640x360. |
| QA-33 | better | Hull closed, waterline there, steps have sides, the beam fades out, no shorts through the shirt in three large pictures of the low stance. Pelicans (node, 36 minutes): never between the eye and her; nearest 5.1 m, not the 8 m of the list. Rest: jagged hard dark shapes at the foot of Long Head; the blue glow is now two rows of beads (finding 10). |
| QA-34 | better | Lab, giants and ordinary waves from afar: no repeated tufts, no square hole (b-34). Node, 160 tries behind five giants: held 4.5 s at most (Cathedral), was 7.1. |
| QA-35 | gone | First picture after 0.07 to 0.23 s; `state.calls` right in 300 of 300 pictures, desk and phone; 55,760 corner runs for 47,872 corners; largest ground piece near a beach under 10,000 triangles. Three textures on the phone page still ask for sharpness 8. |

## New, or left over

1. **S3. White water with flat, paper-like faces hides her completely for 1.0 to 1.2 s.** `?fresh=1&seed=11&hour=20`, 640x360: Space, 4 s, A 1.5 s, D 1.5 s, then hands off; t 9.5 to 10.7. Twice (640x360, and 480x270 with every picture drawn). b-1, b-1-sheet
2. **S3. She stands in black boulders at the foot of Long Head.** Seed 3, about (360, 1056), t 106.6; in the lab at (470, 1139). b-2, b-2b
3. **S3. The eye still enters the rock when she steers on into Long Head** (rest of QA-19, lab). b-3
4. **S4. An old hint comes back over open sea.** After "One more wave" the words "See the fire? Ride onto the sand..." stood there for about 1.3 s. Seed 7, Long Sand, 844x390, touch. Seen once; two further tries did not show it. b-4
5. **S4. In the first 0.1 to 0.2 s of a fall she is drawn several times over.** Seed 3, hour 15, Long Head, every picture drawn. b-5
6. **S4. Her wake crosses white water as a stitched, dotted line.** Seed 3, at the buoy (670, 1387). b-6
7. **S4. A hard curved border between flat green water and clear water at Long Sand.** b-7
8. **S4. "Nothing lost. Watch for the hat." lies on her board at 640x360, on the hat at 400x225.** b-8
9. **S4. Upright, in a jump, her hand and board are cut by the right edge** (rest of QA-02). b-9
10. **S4. The blue glow in night water is two rows of evenly spaced beads.** Near Old Lamp, hour 21.5 (lab); parallel dashes at Gull Sand, seed 6, hour 21. b-10, lowest strip

## Not tested

- Nothing on a real phone, a real graphics card or with ears.
- Bell of the buoy, touch on "Sound is off", bow and stern of anchored boats.
- The back of a crest in the frozen page (only in the lab).
- The square hole of QA-34 was seen once by the first tester; I looked at five giants, not at that same moment.
