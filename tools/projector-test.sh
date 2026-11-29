#!/bin/bash
# Builds a 1080p25 projector/venue test clip for CONTINUE?: overscan frame, 1:1 pixel mapping, near-black steps,
# a motion excerpt, and two sound-check excerpts (Dad's voicemail, the finale) taken from a film render.
# Usage: tools/projector-test.sh <film-1080.mp4> <out.mp4>
set -e
SRC=$1; OUT=$2; T=$(mktemp -d); F=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
dt(){ echo "drawtext=fontfile=$F:text='$1':x=(w-tw)/2:y=$2:fontsize=$3:fontcolor=$4:box=1:boxcolor=black@0.6:boxborderw=8"; }
enc="-c:v libx264 -preset medium -crf 14 -pix_fmt yuv420p -r 25 -c:a aac -b:a 320k -ar 44100 -ac 2"
sil="-f lavfi -i anullsrc=r=44100:cl=stereo"
# A: framing + pixel mapping (20 s)
ffmpeg -loglevel error -y -f lavfi -i "color=c=0x1a1a1a:s=1920x1080:r=25:d=20" -f lavfi -i "nullsrc=s=400x300:d=20,geq=lum='255*mod(X+Y\,2)':cb=128:cr=128" $sil -filter_complex \
"[0]drawbox=x=0:y=0:w=iw:h=ih:color=white:t=2,drawbox=x=48:y=27:w=1824:h=1026:color=red:t=2,drawbox=x=96:y=54:w=1728:h=972:color=yellow:t=2,\
$(dt '1. FRAMING' 110 40 white),$(dt 'You must see the thin WHITE line at the very edge of the picture.' 170 28 white),\
$(dt 'If not, overscan is ON - set the projector or TV to Just Scan, Full, 1-to-1 or Screen Fit.' 210 28 0xffd23f),\
$(dt 'Red = 2.5 percent in, yellow = 5 percent in.' 250 24 0xaaaaaa),\
$(dt 'The square in the middle should look like an even fine grey texture with crisp checks up close.' 860 26 white),\
$(dt 'Blurry, striped or wavy = something is rescaling. Set the player output to exactly 1920x1080.' 900 26 0xffd23f)[a];\
[a][1]overlay=(W-w)/2:(H-h)/2" -map 2:a -t 20 $enc $T/a.mp4
# B: near-black steps + ramp (15 s)
ffmpeg -loglevel error -y -f lavfi -i "nullsrc=s=1920x1080:r=25:d=15,geq=lum='if(lt(Y\,540)\,floor(X/(1920/17))*2\,X*255/1919)':cb=128:cr=128" $sil -filter_complex \
"[0]$(dt '2. DARK SCENES - the top half has 16 near-black steps. You should tell most of them apart.' 380 28 white),\
$(dt 'If the left 4-6 steps merge into black, raise projector brightness or black level a notch.' 420 28 0xffd23f),\
$(dt 'The bottom ramp should be smooth, without hard bands.' 470 26 0xaaaaaa)" -map 1:a -t 15 $enc $T/b.mp4
# C: motion + sharpness excerpt (over-the-shoulder push-in, garage, 10 s)
ffmpeg -loglevel error -y -ss 54.7 -t 10 -i $SRC -filter_complex "[0:v]$(dt '3. MOTION - slow push-ins should glide. If they stutter, set the player output to 50 Hz' 1030 26 white)" -an $T/c0.mp4
ffmpeg -loglevel error -y -i $T/c0.mp4 $sil -map 0:v -map 1:a -t 10 $enc $T/c.mp4
# D, E: sound check from the film itself
ffmpeg -loglevel error -y -ss 107.6 -t 16 -i $SRC -filter_complex "[0:v]$(dt '4. SOUND - Dad must be clear over the organ and rain' 120 30 white)[v]" -map "[v]" -map 0:a $enc $T/d.mp4
ffmpeg -loglevel error -y -ss 220 -t 14 -i $SRC -filter_complex "[0:v]$(dt '5. SOUND - the finale is the loudest moment of the film. Set the volume here.' 1000 30 white)[v]" -map "[v]" -map 0:a $enc $T/e.mp4
printf "file '%s'\n" $T/a.mp4 $T/b.mp4 $T/c.mp4 $T/d.mp4 $T/e.mp4 > $T/l.txt
ffmpeg -loglevel error -y -f concat -safe 0 -i $T/l.txt -c copy -movflags +faststart $OUT
rm -rf $T; echo done $OUT
