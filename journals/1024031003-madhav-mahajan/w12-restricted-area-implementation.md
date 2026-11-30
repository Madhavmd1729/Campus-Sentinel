# Week 12 — Restricted-area implementation

## Objective
Complete person tracking, zone evaluation and closing-time rules.

## Work completed
Integrated YOLO person detection with ByteTrack and normalized camera polygons. Implemented bottom-centre point testing, minimum dwell time and cooldown per track and zone. Configured simulated locations including Outside Library, B Block, COS and Kravings, with closing-time checks evaluated in Asia/Kolkata.

## Testing
Covered inside/outside points, overnight schedules, boundary times, missing timestamps and duplicate suppression.

## Next step
Run the assigned modules through the common analysis API.
