# Week 4 — Backend architecture planning

## Objective
Design a reliable boundary between clients, AI processing and stored data.

## Work completed
Planned Express routes, controllers, services, Mongoose models and central error handling. Defined JWT-based human sessions and a separate AI-service identity token. Established that the backend validates AI results, owns incident persistence and controls evidence access instead of allowing the AI service to write directly to MongoDB.

## Outcome
The backend became the system's single source of truth.

## Next step
Specify API payloads and status transitions.
