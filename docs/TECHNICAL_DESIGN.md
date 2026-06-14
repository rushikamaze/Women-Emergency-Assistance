# Technical Design

## Architecture

The project uses a simple client-server architecture:

- Browser frontend renders dashboards and calls REST APIs.
- Node.js backend serves static files and API endpoints.
- MongoDB Atlas persists users, responders, alerts, contacts, resources, and sessions in deployment.
- Local JSON storage remains available as a development fallback.

This design keeps local setup simple while preserving clear API and data boundaries.

## Security Design

- Passwords are stored as salted SHA-256 hashes for demo use.
- Login returns a bearer token.
- Protected endpoints validate the token.
- Role checks guard admin and responder actions.
- Production deployment should replace local hashing with bcrypt/argon2, add HTTPS, rate limiting, audit logs, and managed secrets.

## Core Entities

- User: identity, role, contact, profile, verification status.
- EmergencyContact: trusted contact for a user.
- Alert: SOS incident with status, location, severity, responder assignment, and timeline.
- SafetyResource: safe zone, helpline, hospital, police station, or transport help point.
- Session: API token mapped to user.

## Alert Lifecycle

1. User taps SOS.
2. Frontend requests browser geolocation.
3. API creates an alert with status `open`.
4. Responders see open alerts.
5. Responder accepts and status becomes `assigned`.
6. Responder updates status to `en-route`, `assisting`, or `closed`.
7. Admin dashboard reflects KPIs and incident state.

## REST API

All protected endpoints use:

```text
Authorization: Bearer <token>
```

Important endpoints:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/me`
- `PATCH /api/me/profile`
- `GET /api/alerts`
- `POST /api/alerts`
- `PATCH /api/alerts/:id/respond`
- `PATCH /api/alerts/:id/status`
- `GET /api/admin/overview`

## Database Modes

The backend checks for `MONGODB_URI`.

- If present, it connects to MongoDB and seeds initial data when the database is empty.
- If missing, it uses `data/runtime-db.json` locally.

Collections:

- `users`
- `contacts`
- `alerts`
- `resources`
- `sessions`

## Deployment Notes

- Set `PORT` to customize the server port.
- Set `MONGODB_URI` and `MONGODB_DB` for persistent cloud storage.
- Add real map tiles and distance calculations for city deployment.
- Add SMS/WhatsApp gateway for trusted contact notifications.
