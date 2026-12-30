#!/bin/sh
# The standing set of pictures, in parallel: tools/look.sh <name>
n=${1:-look}; T="timeout 58 node tools/shots.mjs"; P="pre=6"
$T $n-1 "?$P" $n-2 "?$P&dx=-7&s=-7&eye=4.2,1,1.6,0,0,60" $n-3 "?$P&hour=12&dx=14" &
$T $n-4 "?$P&hour=9.5&eye=30,40,12,40,-10,46&dx=2" $n-5 "?$P&hour=18.4&side=-1" $n-6 "?$P&hour=22&dx=-6&s=-7&eye=4.2,1,1.6,0,0,60" &
$T $n-7 "?$P&hour=23&dx=10" $n-8 "?$P&dx=0&eye=20,-34,7,-14,-6,46" $n-9 "?$P&hour=15&dx=60&eye=0,2,3,0,0,50" &
wait; node tools/sheet.mjs shots/$n.png 3 shots/$n-1.png shots/$n-2.png shots/$n-3.png shots/$n-4.png shots/$n-5.png shots/$n-6.png shots/$n-7.png shots/$n-8.png shots/$n-9.png
