#!/bin/bash
# render_all.sh WORKDIR : 4 parallel chunks -> video.mp4
W=$1; N=$(python3 -c "import json,math;print(math.ceil(json.load(open('$W/timeline.json'))['total']*24))"); C=$(( (N+3)/4 )); P=()
for i in 0 1 2 3; do E=$(( (i+1)*C )); [ $E -gt $N ] && E=$N; node "$(dirname "$0")/render.js" $W video $W/p$i.mp4 $((i*C)) $E & P+=($!); done
for p in ${P[@]}; do wait $p || { echo "chunk failed"; exit 1; }; done
for i in 0 1 2 3; do echo "file '$W/p$i.mp4'"; done > $W/l.txt; ffmpeg -v error -y -f concat -safe 0 -i $W/l.txt -c copy $W/video.mp4 && ffprobe -v 0 -show_entries stream=nb_frames,duration -of csv $W/video.mp4
