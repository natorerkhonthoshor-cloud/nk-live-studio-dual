#!/bin/sh
set -eu
: "${FB_STREAM_URL:=}"
: "${YT_STREAM_URL:=}"
if [ -z "$FB_STREAM_URL" ] && [ -z "$YT_STREAM_URL" ]; then
  echo 'Set FB_STREAM_URL and/or YT_STREAM_URL in .env' >&2
  exit 1
fi
while true; do
  echo 'Waiting for MediaMTX RTSP publisher at rtsp://mediamtx:8554/live ...'
  sleep 3
  OUTPUTS=""
  [ -z "$FB_STREAM_URL" ] || OUTPUTS="$OUTPUTS -f flv $FB_STREAM_URL"
  [ -z "$YT_STREAM_URL" ] || OUTPUTS="$OUTPUTS -f flv $YT_STREAM_URL"
  # shellcheck disable=SC2086
  ffmpeg -hide_banner -loglevel warning -rtsp_transport tcp -i rtsp://mediamtx:8554/live -c:v copy -c:a aac -b:a 128k $OUTPUTS || true
  sleep 3
done
