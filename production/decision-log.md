# Decision log

The studio runs in autonomous mode for this rebuild: it decides, writes the decision here, and the person reviews the result. Newest last.

| # | decision | options | chosen | why |
|---|---|---|---|---|
| 1 | Where the new game lives | beside the old one, or in its place | in its place, on a branch; the old one stays in git history and on `main` until the pull request is merged | "from the ground full again from 0" |
| 2 | How much studio | minimal, standard, full | `standard` rigor with short documents, plus the creative and art directors' reviews | the whole process was asked for, paperwork was not |
| 3 | Automation | collaborative, guided, autonomous | autonomous | one request, one result; every choice listed here |
| 4 | Engine | Web, or an engine | Web: Vite, TypeScript, three.js | the game is a browser game that opens with a click |
| 5 | The concept | five pitches (`design/gdd/game-concept.md`) | "You are the clock", three judges out of three | hook, title and verb are one idea, and it costs little |
| 6 | What was grafted on | about twenty ideas | the riding rule; reefs that make waves; the lens that rises; rips; white means broken water; the hat; the print, only on the sand; the curl that waits a little | everything else makes a calm game into a list |
| 7 | What was left out | tides, weather, nine lamps to light, a line in the sky after each ride, names of moves | out | applause and checklists are scores in disguise |
| 8 | Shape of the sea | endless and invented as you go, or finite and tested | a tested sea about 2.5 km across that joins up with itself at the edges | endless to ride, but every reef has been ridden by a bot before you meet it |
| 9 | The end of a tube | fall in, or let out | the wave breathes her out when the hollow part ends | the riding rule promises that low and still is never punished; a test holds it on six reefs |
| 10 | What makes the curl run | the crest where it stands, or time | time | tied to the crest it ran at 10 to 13 m/s where the design says 8 to 9 |
| 11 | Waves behind an island | only the swell is quiet, or breaking waves too | both | surf rolled over the fire on the beach |
| 12 | Drops in the air | moved by the CPU, or a closed formula on the graphics card | formula | 0.2 ms, and the same number at every frame rate |
| 13 | Animals far away | true size, or as a long lens remembers them | terns up to 3.6 times, the whale 2.1 times | at true size they were specks and could not show where a reef is |
| 14 | The calm lens | fewer movements, or also one field of view | one field of view, 40 degrees a second at most | what the accessibility document asks, now measured by a test |
| 15 | The print | rides on bare paper, or a poster | the last hour's sky on top, each ride a paper-cut swell in the water colour of its hour | the game document and the art bible each had half of it |
| 16 | The look into the sky at the beach | 32 degrees, or until she is out of the picture | 54 to 74 degrees | at 32 she and the island were still there while the scene changed |
| 17 | Which foot is forward | either, or always the left | always the left | the same poses then look different along the wave each way, as they do for a real surfer |
| 18 | How she casts a shadow | a shadow map, or one small sheet on the real water | a sheet of 25 points | the shadow, the reflection and the contact line lie on the moving water, for one draw call |
| 19 | Keys people change | added to the usual ones, or in their place | in their place; Enter, Tab, Escape, M, F and P cannot be taken | nobody can lock themselves out of the menu |
| 20 | Slow devices | fewer pixels only, or also a coarser sea | from the fourth step on, every second column of the water as well | phones are often held back by the shape of the water, not by its pixels |
| 21 | The first picture | as soon as anything can be drawn, or when everything can | the page's own evening stays until every shader is ready, 4 s at most | the first landing on a beach must not stop the picture |
| 22 | When the first evening starts | 17:30, or 17:09 | 17:09 | the sun stands inside the O of the title, the name is a third larger, and there is one more ride in daylight |
| 23 | Ink behind words over the sea | a dark oval, or a halo around the letters | a halo, with a third of it as a wide faint shade | the oval was seen as a box on bright water; contrast next to the letters rose from 4.5 to 7 and more |
| 24 | How fast a ride must render offline | 25 times real time, or 15 | 15 | measured 17 to 20, about 6% of one slow core; more would cost the echo of the room, which one hears |
| 25 | Places and the visit's seed | shuffled every visit, or always the same | always the same | palms, huts and boats are how one finds the way |
| 26 | Rock | a push that can be beaten, or a wall | a wall, on the water and in the air; above 6 m/s a fall | a review rode into a cliff and stayed inside |
| 27 | A turn off the top | stops the sun, or not | the wave keeps her for 2.5 s | the sun stood still in the middle of good rides because a turn goes out to sea for a moment |
| 28 | Shape of Gull Island and the Sisters | a cone and blocks, or a basalt tower and slender stacks | tower and stacks | they are told apart from afar by their outline |
| 29 | Shapes between a soft and a hollow wave | the mean of both, or a lip that unrolls | unrolls | the mean pushed the lip through itself: hard patches on the curtain, little loops on small waves |
| 30 | Size of a small breaking wave | only lower, or lower and narrower | both | a tube squashed flat is no tube; under 0.4 of full size it throws none |
| 31 | Her line in the tube with still hands | s -3.6, or -4.7 | -4.7 | on the rounder wall she swung 1.8 m up and down; now 0.1 m |
| 32 | A slow device | give the pixels back after two steps that brought nothing, or look down to the fifth level | the fifth level | a screen shows whole beats: 32 ms and 20 ms look the same to it, and many would have stayed at 30 pictures a second |
| 33 | The normal ride beside the old game's picture | keep the darker poster wall, or light it from inside | lit from inside | the old wall glowed and this one did not; side by side the old picture won every hour but the tube |
| 34 | Hands off near the curl | leave her at 2 to 4 m, or let the curl wait from 8 m on | the curl waits | near the curl the eye must step out to the side and the sun leaves the picture: 19% of the time, now 5%. Slowing for a tube is not waited for |
| 35 | Opacity of mist | 12%, or 25% | 25% | at 12% nobody saw the plume behind the lip |
| 36 | First play by the owner | build it at once, or finish what is running and design it meanwhile | design now, build after pull request 6's work | the owner asked for it after the rest; the design touches wave, board, lens and sea at once |
| 37 | The hour in the menu | a slider "Light" with eight hours, or only "Hold this light" | only holding | an hour that is free in a menu leaves nothing for one more wave to earn (pillar 1); tests and tools still set it with `pickHour` |
| 38 | The lens on a face | the long lens of the brief, 40°, or a wide one | 57°, near and low | with 40° the wave filled the picture and lost its height; blind judges wanted the wall and the horizon together |
| 39 | The setting sun | vermilion `#FF4B2B`, or amber | amber `#FF9248` | vermilion was darker than the sky around it; vermilion stays for the surfer and the sun of the print |
| 40 | The lip through the day | green at every hour, or amber toward sunset | amber, only where the wall is thin | it is the clock she sees over her head; mixed into the teal wall it looked like sand |
| 41 | The name | a serif typeface, or letters of its own | nine drawn letters | the typeface read as a caption; the O now carries the sun and she never rides through a letter |
| 42 | A board that stands still | she stands on it for ever, or she sits | after 20 s without a hand she sits astride and waits, as surfers do; a rip pauses the count | somebody standing on a still board looked like a stopped game; any key and she is up again |
| 43 | The ghost of the first title | rides as wildly as in "Just watch", or calmly | one turn, then the line and the tube, no tricks | with tricks she fell in one of ten loops, and the first thing a visitor saw was somebody in the foam |
| 44 | The title's picture | turns with the wave, or stands still | stands still, 9° toward the light | after 14 s the sun left the O and the name slid to the edge |
| 45 | The heights of the waves | every wave taller, or sets of uneven lines with giants on a few reefs | sets of six lines, one of them tall; faces of 3.3 to 15.3 m, and five giants of 21.7 to 23.2 m | the owner: "all the waves are the same height ... the biggest should be more than 3 times"; today's highest is 7.1 m |
| 46 | Where giants break | five new places far out, or on the tips of reefs she knows | on five known reefs, on the tall line only, every 89 s | far out they pressed the waves around them flat and nobody met them; here she sees the hill 19 s before |
| 47 | Beside a giant | the ordinary waves there stay, lower, or they are silent | silent wherever the giant would press them flat | a wave that looks rideable and is not is a broken promise |
| 48 | Nobody is put on a giant | the goal and the help at the foot count giants too, or not | not | she chooses it; hands off she glides on |
| 49 | Speed without a wave | a new key, a current, or the button she has | the button she has: low, then up, like a skater; 12 to 13 m/s, hands off 8.5 | pillar 3 now also holds on flat water; no key and no meter to learn |
| 50 | Getting onto a wave | ten more reefs, or a help at the foot of a wave | the foot of an ordinary wave banks her round for 3 s | time to a ride fell from 23.4 to 13.2 s for a bot that pushes, first try from 77% to 91%; the 10 s of the story are not reached: more reefs only if the owner still finds it long |
| 51 | The falling lip | ends in the air as the old game's shape did, or lands | lands, with white water inside and out; the lens tears a hole in it | three rounds of blind judges missed the landing |
| 52 | The rock behind the name | moved, or hidden | far land keeps to the haze while the name stands and comes out of it in 9 s | a smudge between the letters; moving the rock would move its reef |
| 53 | How loud a giant is | as size asks, 14 dB over an ordinary wave, or less | 6 dB louder and deeper | louder, the limiter flattens everything else, music first |
| 54 | Finding the next wave | an arrow or a map; more reefs; words only; the board and the water help | hands off the board comes round toward the next wave; an ordinary wave draws whoever is behind its crest over onto its front; the hint says which way to face, 5 s after a ride | a stranger looks after the wave that has gone, and the next one comes from behind. Middle of the search 36 to 20 s, 90 of 100 from 134 to 59 s, nobody led to a giant. More reefs do not help: from the end of a ride there is one within 17 s already. The words and the turn alone did not help either: without the draw she still followed the back; with it, but without words, 23 and 81 s |
| 55 | Who sits | nobody talks to her, or one word | one word, once, 12 s after she has sat down | a playtester without a wave slowed down and sat, and nothing was said; no wave takes her there (riding, rule 14, stays), so she must hear where the next one comes from |
| 56 | Birds over the next wave | terns gather where it stands up, or stay over their reef | they stay over their reef | tried: the search is over before they are there |
| 57 | "Low: Press", the second press in the air | it flips on Down and S, or it stands her up on every key | it stands her up; the next one flips her forward, Up, W and the stick flip at any time | the setting is for hands that cannot hold: low must never be a state she cannot leave |
| 58 | A pad goes in the middle of a ride | the menu opens, or she rides on | she stands up and rides on hands off | nothing is lost by waiting, and a menu would ask for the hand that has just gone |
| 59 | Where the buttons of the print stand | under it, over her and the fire, or on the sand left of her | left of her in every lying window | she and the fire are the end of the day; words may break in two, the picture may not |
| 60 | Words on the print | small as on a poster, or large enough for a phone | large, the signature as large but quieter | on a phone it is looked at 260 to 360 px wide, never from the wall |
| 61 | She steers up into the thrown roof | she hangs there; any touch is a fall; she slides back down, and only steering on up fells her | the third: 0.6 s of steering up the leaning wall, 1 s in any case | hanging head down for up to 5 s was plainly wrong, a fall at the first touch punishes who only rides high. In 8 minutes: clumsy hands 3 times, 0.9 s in all, falls as before (1); the ghost never; who lets go never falls |
| 62 | Out to sea through white water | it holds her; a faster board; low goes under it, standing goes over it | low goes under it, standing goes over it | a surfer ducks. A bore ran against her at the speed she had, so nobody won a metre: 150 m from the big breaks took nobody at the Sisters under 130 s hands off, now 31 (worst 40), with low now and then 25 (worst 31) |
| 63 | Behind the crest of a giant | its back draws her over like that of an ordinary wave; it carries her along; it lets her go | it lets her go after 2 s without coming nearer | nobody is put on a giant (54), and 8 s behind a hill with nothing to do is lost time. Who is coming nearer still catches it |
