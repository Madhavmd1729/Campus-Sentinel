# Week 4 — Architecture planning

## Objective
Define the responsibilities and communication boundaries of the complete system.

## Work completed
Planned a React frontend, Node.js/Express backend, MongoDB database and Python FastAPI AI service. Established the backend as the single source of truth: the AI service submits detections, the backend validates and stores incidents, and the dashboard presents them to an administrator. Distinguished JWT authentication for people from a service token for the AI process.

## Key decision
The AI service must not write directly to MongoDB or take automatic action.

## Next step
Document the detailed smoking and restricted-zone workflows.
