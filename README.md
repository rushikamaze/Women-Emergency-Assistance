# Women Safety & Emergency Assistance Platform

A responsive web-based safety platform for instant SOS alerts, trusted contact management, nearby responder coordination, safety zones, incident tracking, and admin monitoring.

## Features

- User, volunteer, and admin role flows
- One-click SOS emergency alert
- Real-time browser location capture
- Trusted emergency contacts
- Nearby volunteers and support teams
- Safe zones and emergency resources
- Volunteer accept/decline and response status updates
- Admin dashboard for users, responders, alerts, verification, safety resources, and KPIs
- JSON-file datastore for easy local execution
- REST API backend using Node.js built-in modules

## Tech Stack

- Frontend: HTML5, CSS3, JavaScript
- Backend: Node.js REST API
- Database: MongoDB Atlas for deployment, local JSON fallback for development
- Deployment target: Any Node-capable host

## Run Locally

```bash
cd women-safety-platform
npm start
```

Open:

```text
http://localhost:4200
```

## MongoDB Setup

For local JSON demo mode, run without a `.env` file.

For MongoDB mode, create a `.env` file from `.env.example`:

```text
MONGODB_URI=your_mongodb_atlas_connection_string
MONGODB_DB=sheshield
```

When MongoDB is enabled, the app automatically seeds demo users, contacts, alerts, and safety resources if the database is empty.

## Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| User | anya@example.com | password123 |
| Volunteer | kavya.volunteer@example.com | password123 |
| Admin | admin@sheshield.local | admin123 |

## API Summary

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/me`
- `PATCH /api/me/profile`
- `GET /api/contacts`
- `POST /api/contacts`
- `DELETE /api/contacts/:id`
- `GET /api/responders`
- `GET /api/resources`
- `GET /api/alerts`
- `POST /api/alerts`
- `PATCH /api/alerts/:id/status`
- `PATCH /api/alerts/:id/respond`
- `GET /api/admin/overview`
- `PATCH /api/admin/responders/:id/verify`

## Folder Structure

```text
women-safety-platform/
  backend/
    server.js
  data/
    seed.json
  docs/
    PRD.md
    TECHNICAL_DESIGN.md
  frontend/
    index.html
    styles.css
    app.js
  package.json
```

## Notes

This is a Phase 1 web-only implementation. It does not directly integrate with police systems, wearable devices, SMS gateways, or native mobile SOS widgets. Those are listed as future enhancements in the documentation.
