# Week 10 — Integration planning

## Objective
Prepare the AI modules for end-to-end integration.

## Work completed
Planned FastAPI endpoints for video upload, analysis and model status. Defined one shared model manager so checkpoints load once, with CUDA selection and CPU fallback. Specified that detections include incident type, camera, timestamp, confidence and evidence, and that the backend uses an AI-service token to protect machine-to-machine requests.

## Outcome
The integration contract reduced coupling between model code and the rest of the application.

## Next step
Finalize and verify the smoking implementation.
