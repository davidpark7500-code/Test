#!/bin/bash
# Social versions of CONTINUE? with a corner handle, an end card, and copyright metadata.
# Usage: tools/make-social.sh "@handle" "website.com" "Your Name" <out-dir>
# Makes: <out-dir>/CONTINUE-full-1080p-social.mp4 (4:15) and <out-dir>/CONTINUE-teaser-vertical-30s-social.mp4
set -e
H="$1"; S="$2"; N="$3"; O="${4:-.}"; YEAR=$(date +%Y); cd "$(dirname "$0")/.."
Q="handle=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$H")&site=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$S")&by=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$N")"
META=(-metadata title="CONTINUE? An 8-Bit Story" -metadata artist="$N" -metadata copyright="(c) $YEAR $N. All rights reserved. $H $S" -metadata comment="Story, script and edit by $N ($H, $S)")
node tools/assemble-v2.js "$O/_full.mp4" --hd-from-4k --query "$Q"
ffmpeg -loglevel error -y -i "$O/_full.mp4" -map 0 -c copy "${META[@]}" -movflags +faststart "$O/CONTINUE-full-1080p-social.mp4" && rm "$O/_full.mp4"
node tools/teaser-vertical-30.js "$O/_teaser.mp4" --handle "$H" --site "$S"
ffmpeg -loglevel error -y -i "$O/_teaser.mp4" -map 0 -c copy "${META[@]}" -movflags +faststart "$O/CONTINUE-teaser-vertical-30s-social.mp4" && rm "$O/_teaser.mp4"
echo done "$O"
