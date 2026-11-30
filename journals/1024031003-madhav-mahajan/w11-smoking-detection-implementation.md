# Week 11 — Smoking detection implementation

## Objective
Complete the smoking-detection pipeline used by the AI service.

## Work completed
Integrated the trained custom CNN checkpoint and fine-tuned cigarette YOLO checkpoint through a reusable analyzer. Added controlled frame sampling and configurable decision rules. Recorded model metadata and kept the CNN and detector results separate so failures and disagreements remain visible during evaluation.

## Testing
Checked model loading, tensor shapes, finite outputs, checkpoint verification and inference behaviour. Avoided claiming production accuracy where final test-set evidence was incomplete.

## Next step
Complete restricted-area inference and event suppression.
