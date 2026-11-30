# Week 15 — Deployment preparation

## Objective
Connect the GPU-dependent local AI service to the deployed application at no hosting cost.

## Work completed
Prepared a project-local Cloudflare tunnel launcher for the FastAPI service. Verified local AI health before opening the tunnel and documented how the temporary public URL is supplied to the Render backend together with the unchanged service token. Kept all AI tools inside the project folder.

## Limitation
The tunnel and AI detection work only while the laptop and launcher window remain running; restarting it may create a new URL.

## Next step
Perform final end-to-end checks with the deployed frontend and backend.
