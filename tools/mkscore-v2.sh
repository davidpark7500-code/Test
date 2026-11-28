#!/bin/bash
# Builds continue/v2/audio/score-v2.mp3 from the cues in audio/cues. Every change is a crossfade or a dip, never a hard stop.
# cue: file  src_in  src_out  film_at  gain_dB  fade_in  fade_out
cd "$(dirname "$0")/../continue/v2/audio"
CUES=(
# Key plan: D (1994) -> Dm/G (startup) -> D (recital) -> Dm (collapse) -> A (couch, voicemail, grave, countdown: the unresolved dominant) -> D (CONTINUE resolves) -> D (2052, finale, reprise).
# c11p2 = c11 +2 semitones (C->D), c41m2 = c41 -2 (B->A), c42p1 = c42 +1 (Ab->A); rubberband, timing unchanged.
# Entrances are placed on the outgoing cue's beat grid (librosa beat tracking), so handovers land on the beat.
"cues/c11p2.wav 0  36    0      -3  0.5 0"    # 1994: soft synth lullaby (D)
"cues/c21.mp3   0  47.8  33.02  -4  0.6 2.92" # 2014-19: driving synth, first beat on the lullaby's beat; fades out to end exactly on its own beat at 80.82
"cues/c12.mp3   0  14    80.34  -8  1.5 3"    # recital: lullaby (D) enters on that beat
"cues/c32.mp3   9  25    92.0   1   2.5 2"    # collapse (Dm): clock + organ, settles on its own over GAME OVER
"cues/c41m2.wav 0  34    104.3  -1  2   0"    # couch / voicemail: organ (A) swells back up as the scene opens
"cues/c51.mp3   0  24    136.0  -5  3   0"    # grave: lone reverb guitar (A)
"cues/c42p1.wav 2  18.5  155.0  -6  3   2.5"    # countdown: faint organ bed (A), waiting to resolve
"cues/c61.mp3   0  37    170.0  0   0.3 0"    # CONTINUE: post-rock (D), the resolution
"cues/c72.mp3   0  17    201.96 -2  2.5 0"    # 2052: the synth again, first beat on the post-rock's beat
"cues/c81.mp3   0  19.5  217.41 2.5 3   4"    # finale: swells in under 'Kiddo', on the 2052 cue's beat
"cues/c11p2.wav 20 36    234.26 -6  3   0"    # final score: the title-screen lullaby returns, on the finale's beat
)
# dips (film time): start end dB ramp
DUCKS="43.9 45.0 -6 0.3;76.6 80.7 -10 0.6"
IN=(); F=""; L=""; i=0
for c in "${CUES[@]}"; do set -- $c
  IN+=(-i "$1"); d=$(echo "$3-$2"|bc); fo=$(echo "$d-$7"|bc); ms=$(echo "$4*1000/1"|bc)
  F+="[$i:a]aresample=44100,aformat=channel_layouts=stereo,atrim=$2:$3,asetpts=PTS-STARTPTS,volume=${5}dB,afade=t=in:d=$6"
  [ "$7" != "0" ] && F+=",afade=t=out:st=$fo:d=$7"
  F+=",adelay=${ms}|${ms}[a$i];"; L+="[a$i]"; i=$((i+1))
done
E="0"; IFS=';' read -ra DS <<< "$DUCKS"; for d in "${DS[@]}"; do set -- $d; E+="+($3)*clip(min((t-$1+$4)/$4\,($2+$4-t)/$4)\,0\,1)"; done
F+="${L}amix=inputs=$i:normalize=0:dropout_transition=0,apad,atrim=0:250,volume=volume='pow(10\,($E)/20)':eval=frame,alimiter=limit=0.89:level=false[o]"
ffmpeg -loglevel error -y "${IN[@]}" -filter_complex "$F" -map "[o]" -c:a libmp3lame -b:a 320k score-v2.mp3
