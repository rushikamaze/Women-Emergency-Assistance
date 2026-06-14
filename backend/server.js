import http from "node:http";
import { readFile, writeFile, access, mkdir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { MongoClient } from "mongodb";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const seedPath = path.join(dataDir, "seed.json");
const dbPath = path.join(dataDir, "runtime-db.json");
const frontendDir = path.join(rootDir, "frontend");
const PORT = Number(process.env.PORT || 4200);
const collections = ["users", "contacts", "alerts", "resources", "sessions"];

let mongoClient = null;
let mongoDatabase = null;

const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function sendJson(res, status, payload) {
  res.writeHead(status, jsonHeaders);
  res.end(JSON.stringify(payload));
}

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function hashPassword(password, salt) {
  return crypto.createHash("sha256").update(`${salt}:${password}`).digest("hex");
}

function publicUser(user) {
  const { passwordHash, salt, ...safeUser } = user;
  return safeUser;
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  return Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim().split("="))
      .filter(([key, value]) => key && value)
  );
}

async function loadEnvFile() {
  const envPath = path.join(rootDir, ".env");
  try {
    const env = await readFile(envPath, "utf8");
    for (const line of env.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const [key, ...valueParts] = trimmed.split("=");
      if (key && !process.env[key]) {
        process.env[key] = valueParts.join("=").replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    // .env is optional. Hosted deployments normally provide environment variables directly.
  }
}

async function getMongoDatabase() {
  if (!process.env.MONGODB_URI) return null;
  if (mongoDatabase) return mongoDatabase;

  mongoClient = new MongoClient(process.env.MONGODB_URI);
  await mongoClient.connect();
  mongoDatabase = mongoClient.db(process.env.MONGODB_DB || "sheshield");
  await seedMongoIfNeeded(mongoDatabase);
  return mongoDatabase;
}

async function seedMongoIfNeeded(database) {
  const userCount = await database.collection("users").countDocuments();
  if (userCount > 0) return;

  const seed = JSON.parse(await readFile(seedPath, "utf8"));
  await Promise.all(
    collections.map(async (name) => {
      const docs = seed[name] || [];
      if (docs.length) await database.collection(name).insertMany(docs);
    })
  );
}

async function ensureDb() {
  await mkdir(dataDir, { recursive: true });
  try {
    await access(dbPath);
  } catch {
    const seed = await readFile(seedPath, "utf8");
    await writeFile(dbPath, seed, "utf8");
  }
}

async function readDb() {
  const database = await getMongoDatabase();
  if (database) {
    const entries = await Promise.all(
      collections.map(async (name) => [name, await database.collection(name).find({}, { projection: { _id: 0 } }).toArray()])
    );
    return Object.fromEntries(entries);
  }

  await ensureDb();
  return JSON.parse(await readFile(dbPath, "utf8"));
}

async function writeDb(db) {
  const database = await getMongoDatabase();
  if (database) {
    await Promise.all(
      collections.map(async (name) => {
        const collection = database.collection(name);
        await collection.deleteMany({});
        const docs = db[name] || [];
        if (docs.length) await collection.insertMany(docs);
      })
    );
    return;
  }

  await writeFile(dbPath, `${JSON.stringify(db, null, 2)}\n`, "utf8");
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function getAuth(req, db) {
  const header = req.headers.authorization || "";
  const tokenFromHeader = header.startsWith("Bearer ") ? header.slice(7) : "";
  const token = tokenFromHeader || parseCookies(req).sheshieldToken;
  if (!token) return null;

  const session = db.sessions.find((item) => item.token === token);
  if (!session) return null;

  const user = db.users.find((item) => item.id === session.userId);
  if (!user) return null;

  return { token, session, user };
}

function requireRole(auth, roles) {
  return auth && roles.includes(auth.user.role);
}

function minutesBetween(start, end) {
  return Math.max(1, Math.round((new Date(end) - new Date(start)) / 60000));
}

function calculateOverview(db) {
  const users = db.users.filter((user) => user.role === "user");
  const responders = db.users.filter((user) => ["volunteer", "support"].includes(user.role));
  const totalAlerts = db.alerts.length;
  const closedAlerts = db.alerts.filter((alert) => alert.status === "closed");
  const acceptedAlerts = db.alerts.filter((alert) => alert.assignedResponderId);
  const responseTimes = closedAlerts
    .filter((alert) => alert.closedAt)
    .map((alert) => minutesBetween(alert.createdAt, alert.closedAt));
  const avgResponseTime = responseTimes.length
    ? Math.round(responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length)
    : 0;

  return {
    kpis: {
      registeredUsers: users.length,
      verifiedResponders: responders.filter((user) => user.verified).length,
      emergencyAlerts: totalAlerts,
      openAlerts: db.alerts.filter((alert) => alert.status !== "closed").length,
      avgResponseTime,
      successfulAssistanceRate: totalAlerts ? Math.round((closedAlerts.length / totalAlerts) * 100) : 0,
      volunteerResponseRate: totalAlerts ? Math.round((acceptedAlerts.length / totalAlerts) * 100) : 0,
      monthlyActiveUsers: new Set(db.alerts.map((alert) => alert.userId)).size
    },
    users: db.users.map(publicUser),
    alerts: db.alerts,
    resources: db.resources
  };
}

function visibleAlertsForUser(db, user) {
  if (user.role === "admin") return db.alerts;
  if (["volunteer", "support"].includes(user.role)) {
    return db.alerts.filter(
      (alert) => alert.status !== "closed" || alert.assignedResponderId === user.id
    );
  }
  return db.alerts.filter((alert) => alert.userId === user.id);
}

async function handleApi(req, res, pathname) {
  const db = await readDb();
  const auth = await getAuth(req, db);

  if (req.method === "POST" && pathname === "/api/auth/register") {
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");
    const role = ["user", "volunteer", "support"].includes(body.role) ? body.role : "user";

    if (!name || !email || !phone || password.length < 6) {
      return sendJson(res, 400, { message: "Name, email, phone, and a 6+ character password are required." });
    }
    if (db.users.some((user) => user.email === email)) {
      return sendJson(res, 409, { message: "An account with this email already exists." });
    }

    const salt = id("salt");
    const user = {
      id: id(role === "user" ? "usr" : "vol"),
      name,
      email,
      phone,
      role,
      passwordHash: hashPassword(password, salt),
      salt,
      verified: role === "user",
      createdAt: new Date().toISOString(),
      profile: {}
    };
    db.users.push(user);
    const token = id("tok");
    db.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
    await writeDb(db);
    return sendJson(res, 201, { token, user: publicUser(user) });
  }

  if (req.method === "POST" && pathname === "/api/auth/login") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const user = db.users.find((item) => item.email === email);

    if (!user || hashPassword(password, user.salt) !== user.passwordHash) {
      return sendJson(res, 401, { message: "Invalid email or password." });
    }

    const token = id("tok");
    db.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
    await writeDb(db);
    return sendJson(res, 200, { token, user: publicUser(user) });
  }

  if (req.method === "POST" && pathname === "/api/auth/logout") {
    if (auth) {
      db.sessions = db.sessions.filter((session) => session.token !== auth.token);
      await writeDb(db);
    }
    return sendJson(res, 200, { message: "Logged out" });
  }

  if (!auth) {
    return sendJson(res, 401, { message: "Authentication required." });
  }

  if (req.method === "GET" && pathname === "/api/me") {
    return sendJson(res, 200, { user: publicUser(auth.user) });
  }

  if (req.method === "PATCH" && pathname === "/api/me/profile") {
    const body = await readBody(req);
    auth.user.profile = { ...auth.user.profile, ...body.profile };
    if (body.phone) auth.user.phone = String(body.phone).trim();
    await writeDb(db);
    return sendJson(res, 200, { user: publicUser(auth.user) });
  }

  if (req.method === "GET" && pathname === "/api/contacts") {
    return sendJson(res, 200, { contacts: db.contacts.filter((contact) => contact.userId === auth.user.id) });
  }

  if (req.method === "POST" && pathname === "/api/contacts") {
    if (auth.user.role !== "user") {
      return sendJson(res, 403, { message: "Only users can manage emergency contacts." });
    }
    const body = await readBody(req);
    const contact = {
      id: id("cnt"),
      userId: auth.user.id,
      name: String(body.name || "").trim(),
      relation: String(body.relation || "").trim(),
      phone: String(body.phone || "").trim(),
      email: String(body.email || "").trim()
    };
    if (!contact.name || !contact.phone) {
      return sendJson(res, 400, { message: "Contact name and phone are required." });
    }
    db.contacts.push(contact);
    await writeDb(db);
    return sendJson(res, 201, { contact });
  }

  const contactMatch = pathname.match(/^\/api\/contacts\/([^/]+)$/);
  if (req.method === "DELETE" && contactMatch) {
    const contact = db.contacts.find((item) => item.id === contactMatch[1]);
    if (!contact || contact.userId !== auth.user.id) {
      return sendJson(res, 404, { message: "Contact not found." });
    }
    db.contacts = db.contacts.filter((item) => item.id !== contact.id);
    await writeDb(db);
    return sendJson(res, 200, { message: "Contact removed." });
  }

  if (req.method === "GET" && pathname === "/api/responders") {
    const responders = db.users
      .filter((user) => ["volunteer", "support"].includes(user.role))
      .map(publicUser);
    return sendJson(res, 200, { responders });
  }

  if (req.method === "GET" && pathname === "/api/resources") {
    return sendJson(res, 200, { resources: db.resources });
  }

  if (req.method === "GET" && pathname === "/api/alerts") {
    return sendJson(res, 200, { alerts: visibleAlertsForUser(db, auth.user) });
  }

  if (req.method === "POST" && pathname === "/api/alerts") {
    if (auth.user.role !== "user") {
      return sendJson(res, 403, { message: "Only users can create SOS alerts." });
    }
    const body = await readBody(req);
    const now = new Date().toISOString();
    const alert = {
      id: id("alt"),
      userId: auth.user.id,
      userName: auth.user.name,
      message: String(body.message || "SOS emergency assistance requested").trim(),
      severity: ["medium", "high", "critical"].includes(body.severity) ? body.severity : "critical",
      status: "open",
      createdAt: now,
      closedAt: null,
      location: {
        lat: Number(body.location?.lat || 12.9716),
        lng: Number(body.location?.lng || 77.5946),
        accuracy: Number(body.location?.accuracy || 0),
        label: String(body.location?.label || "Shared browser location")
      },
      assignedResponderId: null,
      assignedResponderName: null,
      timeline: [
        {
          at: now,
          text: "SOS alert created and nearby responders notified"
        }
      ]
    };
    db.alerts.unshift(alert);
    await writeDb(db);
    return sendJson(res, 201, { alert });
  }

  const respondMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/respond$/);
  if (req.method === "PATCH" && respondMatch) {
    if (!requireRole(auth, ["volunteer", "support", "admin"])) {
      return sendJson(res, 403, { message: "Responder access required." });
    }
    const body = await readBody(req);
    const alert = db.alerts.find((item) => item.id === respondMatch[1]);
    if (!alert) return sendJson(res, 404, { message: "Alert not found." });
    if (alert.status === "closed") return sendJson(res, 409, { message: "This alert is already closed." });

    const accepted = body.action !== "decline";
    const now = new Date().toISOString();
    if (accepted) {
      alert.status = "assigned";
      alert.assignedResponderId = auth.user.id;
      alert.assignedResponderName = auth.user.name;
      alert.timeline.push({ at: now, text: `${auth.user.name} accepted the assistance request` });
    } else {
      alert.timeline.push({ at: now, text: `${auth.user.name} declined the assistance request` });
    }
    await writeDb(db);
    return sendJson(res, 200, { alert });
  }

  const statusMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/status$/);
  if (req.method === "PATCH" && statusMatch) {
    const alert = db.alerts.find((item) => item.id === statusMatch[1]);
    if (!alert) return sendJson(res, 404, { message: "Alert not found." });
    const canUpdate =
      auth.user.role === "admin" ||
      alert.userId === auth.user.id ||
      alert.assignedResponderId === auth.user.id;
    if (!canUpdate) return sendJson(res, 403, { message: "You cannot update this alert." });

    const body = await readBody(req);
    const validStatuses = ["open", "assigned", "en-route", "assisting", "closed"];
    if (!validStatuses.includes(body.status)) {
      return sendJson(res, 400, { message: "Invalid alert status." });
    }
    alert.status = body.status;
    const now = new Date().toISOString();
    if (body.status === "closed") alert.closedAt = now;
    alert.timeline.push({
      at: now,
      text: body.note ? String(body.note).trim() : `Status updated to ${body.status}`
    });
    await writeDb(db);
    return sendJson(res, 200, { alert });
  }

  if (req.method === "GET" && pathname === "/api/admin/overview") {
    if (!requireRole(auth, ["admin"])) return sendJson(res, 403, { message: "Admin access required." });
    return sendJson(res, 200, calculateOverview(db));
  }

  const verifyMatch = pathname.match(/^\/api\/admin\/responders\/([^/]+)\/verify$/);
  if (req.method === "PATCH" && verifyMatch) {
    if (!requireRole(auth, ["admin"])) return sendJson(res, 403, { message: "Admin access required." });
    const responder = db.users.find((user) => user.id === verifyMatch[1]);
    if (!responder || !["volunteer", "support"].includes(responder.role)) {
      return sendJson(res, 404, { message: "Responder not found." });
    }
    const body = await readBody(req);
    responder.verified = Boolean(body.verified);
    await writeDb(db);
    return sendJson(res, 200, { responder: publicUser(responder) });
  }

  return sendJson(res, 404, { message: "API route not found." });
}

async function serveStatic(req, res, pathname) {
  const routePath = pathname === "/" ? "/index.html" : pathname;
  const requested = path.normalize(decodeURIComponent(routePath)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(frontendDir, requested);

  if (!filePath.startsWith(frontendDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    await access(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream"
    });
    createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url.pathname);
      return;
    }
    await serveStatic(req, res, url.pathname);
  } catch (error) {
    sendJson(res, 500, { message: error.message || "Server error" });
  }
});

await loadEnvFile();

server.listen(PORT, () => {
  const databaseMode = process.env.MONGODB_URI ? "MongoDB" : "local JSON";
  console.log(`Women Safety Platform running at http://localhost:${PORT} using ${databaseMode} datastore`);
});
