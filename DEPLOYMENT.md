# Deployment Guide

## Recommended Platform: Render

This project has both frontend and backend code, so deploy it as a Node web service.

## Steps

1. Create a GitHub repository.
2. Upload this project folder to GitHub.
3. Go to [Render](https://render.com).
4. Create a new **Web Service**.
5. Connect your GitHub repository.
6. Use these settings:

```text
Environment: Node
Build Command: npm install
Start Command: npm start
```

7. Click **Deploy Web Service**.

## MongoDB Atlas Setup

For persistent deployed data, use MongoDB Atlas.

1. Create a free MongoDB Atlas account.
2. Create a free M0 cluster.
3. Create a database user with username and password.
4. In **Network Access**, allow Render to connect. For a demo project you can use:

```text
0.0.0.0/0
```

5. Copy the connection string from **Connect > Drivers**.
6. On Render, open your Web Service settings and add environment variables:

```text
MONGODB_URI=your_mongodb_atlas_connection_string
MONGODB_DB=sheshield
```

Do not commit your real MongoDB password to GitHub.

If `MONGODB_URI` is not set, the app falls back to local JSON storage.

## After Deployment

Render will give you a live URL like:

```text
https://your-app-name.onrender.com
```

Use that URL to open the live website.

## Demo Login

```text
User: anya@example.com / password123
Volunteer: kavya.volunteer@example.com / password123
Admin: admin@sheshield.local / admin123
```
