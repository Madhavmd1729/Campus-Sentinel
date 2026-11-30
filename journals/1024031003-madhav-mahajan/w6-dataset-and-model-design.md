# Week 6 — Dataset and model design

## Objective
Design reproducible training and validation processes.

## Work completed
Planned separate smoking-image and cigarette-object datasets, deterministic splits and duplicate checks. Chose a custom PyTorch CNN for smoking classification and a fine-tuned Ultralytics YOLO model for cigarette localization. For restricted zones, selected a pretrained person detector with ByteTrack, polygon rules, dwell time and cooldown logic rather than training another model unnecessarily.

## Outcome
The design separated learned visual evidence from configurable campus rules.

## Next step
Build and test the first model and rule prototypes.
