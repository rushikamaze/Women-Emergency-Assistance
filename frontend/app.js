const app = document.querySelector("#app");
const toast = document.querySelector("#toast");

const state = {
  token: localStorage.getItem("sheshieldToken") || "",
  user: JSON.parse(localStorage.getItem("sheshieldUser") || "null"),
  view: "dashboard",
  alerts: [],
  contacts: [],
  resources: [],
  responders: [],
  admin: null
};

const navByRole = {
  user: [
    ["dashboard", "Dashboard"],
    ["sos", "SOS"],
    ["contacts", "Contacts"],
    ["resources", "Resources"],
    ["history", "History"],
    ["profile", "Profile"]
  ],
  volunteer: [
    ["dashboard", "Dashboard"],
    ["alerts", "Nearby Alerts"],
    ["resources", "Resources"],
    ["profile", "Profile"]
  ],
  support: [
    ["dashboard", "Dashboard"],
    ["alerts", "Nearby Alerts"],
    ["resources", "Resources"],
    ["profile", "Profile"]
  ],
  admin: [
    ["dashboard", "Dashboard"],
    ["adminAlerts", "Incidents"],
    ["adminUsers", "Users"],
    ["resources", "Resources"],
    ["profile", "Profile"]
  ]
};

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2800);
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}

function setSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem("sheshieldToken", token);
  localStorage.setItem("sheshieldUser", JSON.stringify(user));
}

function clearSession() {
  state.token = "";
  state.user = null;
  state.view = "dashboard";
  localStorage.removeItem("sheshieldToken");
  localStorage.removeItem("sheshieldUser");
}

function roleLabel(role) {
  return role === "support" ? "Support Team" : role.charAt(0).toUpperCase() + role.slice(1);
}

function formatDate(value) {
  if (!value) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function badge(status) {
  const klass = status === "closed" ? "green" : status === "open" ? "danger" : "yellow";
  return `<span class="badge ${klass}">${status}</span>`;
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

async function loadData() {
  if (!state.user) return;
  const requests = [
    api("/api/alerts").then((data) => (state.alerts = data.alerts)),
    api("/api/resources").then((data) => (state.resources = data.resources)),
    api("/api/responders").then((data) => (state.responders = data.responders))
  ];
  if (state.user.role === "user") {
    requests.push(api("/api/contacts").then((data) => (state.contacts = data.contacts)));
  }
  if (state.user.role === "admin") {
    requests.push(api("/api/admin/overview").then((data) => (state.admin = data)));
  }
  await Promise.all(requests);
}

function renderAuth(mode = "login") {
  const isLogin = mode === "login";
  app.innerHTML = `
    <main class="auth-page">
      <section class="auth-visual">
        <div class="brand">
          <div class="brand-mark">SS</div>
          <div>
            <h1>SheShield</h1>
            <span>Women Safety & Emergency Assistance</span>
          </div>
        </div>
        <div>
          <h1>Fast alerts. Trusted responders. Safer journeys.</h1>
          <p>A web platform for SOS requests, location sharing, volunteer coordination, safe zones, and admin incident monitoring.</p>
        </div>
      </section>
      <section class="auth-box">
        <h2>${isLogin ? "Sign in" : "Create account"}</h2>
        <p>${isLogin ? "Use your registered account." : "Register as a user, volunteer, or support team."}</p>
        <form class="form" id="authForm">
          ${!isLogin ? `
            <label>Name <input name="name" required placeholder="Full name" /></label>
            <label>Phone <input name="phone" required placeholder="+91 98765 43210" /></label>
            <label>Role
              <select name="role">
                <option value="user">User</option>
                <option value="volunteer">Volunteer</option>
                <option value="support">Support Team</option>
              </select>
            </label>
          ` : ""}
          <label>Email <input name="email" required type="email" placeholder="Enter your email address" /></label>
          <label>Password <input name="password" required type="password" placeholder="Enter your password" /></label>
          <button class="btn primary" type="submit">${isLogin ? "Sign in" : "Register"}</button>
        </form>
        ${!isLogin ? `<p class="small">Volunteer accounts require admin verification.</p>` : ""}
        <button class="link-btn" id="switchAuth">${isLogin ? "Create a new account" : "I already have an account"}</button>
      </section>
    </main>
  `;

  document.querySelector("#switchAuth").addEventListener("click", () => renderAuth(isLogin ? "register" : "login"));
  document.querySelector("#authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    try {
      const data = await api(isLogin ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        body: JSON.stringify(form)
      });
      setSession(data.token, data.user);
      showToast(`Welcome, ${data.user.name}`);
      await loadData();
      renderApp();
    } catch (error) {
      showToast(error.message);
    }
  });
}

function renderShell(content) {
  const nav = navByRole[state.user.role] || navByRole.user;
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">SS</div>
          <div>
            <h1>SheShield</h1>
            <span>${roleLabel(state.user.role)}</span>
          </div>
        </div>
        <nav class="nav">
          ${nav.map(([key, label]) => `<button class="${state.view === key ? "active" : ""}" data-view="${key}">${label}</button>`).join("")}
        </nav>
        <div class="sidebar-footer">
          <div>
            <strong>${safe(state.user.name)}</strong>
            <div class="role-chip">${safe(state.user.email)}</div>
          </div>
          <button class="btn ghost" id="logoutBtn">Logout</button>
        </div>
      </aside>
      <main class="main">${content}</main>
    </div>
  `;

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      state.view = button.dataset.view;
      renderApp();
    });
  });
  document.querySelector("#logoutBtn").addEventListener("click", async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // Local logout should still proceed if the network request fails.
    }
    clearSession();
    renderAuth();
  });
}

function viewHeader(title, subtitle) {
  return `
    <div class="topbar">
      <div>
        <h2>${title}</h2>
        <p>${subtitle}</p>
      </div>
      <span class="badge ${state.user.verified ? "green" : "yellow"}">${state.user.verified ? "Verified" : "Pending verification"}</span>
    </div>
  `;
}

function renderDashboard() {
  const openAlerts = state.alerts.filter((alert) => alert.status !== "closed");
  const verifiedResponders = state.responders.filter((responder) => responder.verified);

  if (state.user.role === "admin" && state.admin) {
    const k = state.admin.kpis;
    return `
      ${viewHeader("Command Dashboard", "Monitor incidents, responders, and safety outcomes.")}
      <section class="grid three">
        ${metric("Registered Users", k.registeredUsers)}
        ${metric("Emergency Alerts", k.emergencyAlerts)}
        ${metric("Open Alerts", k.openAlerts)}
        ${metric("Avg Response", `${k.avgResponseTime} min`)}
        ${metric("Assistance Rate", `${k.successfulAssistanceRate}%`)}
        ${metric("Volunteer Response", `${k.volunteerResponseRate}%`)}
      </section>
      <section class="grid two" style="margin-top:16px">
        ${alertList("Recent Incidents", state.admin.alerts.slice(0, 5), true)}
        ${resourceList("Safety Resources", state.resources.slice(0, 5))}
      </section>
    `;
  }

  return `
    ${viewHeader("Safety Dashboard", "Quick actions, active alerts, responders, and nearby help points.")}
    <section class="sos-zone">
      <button class="sos-button" id="quickSos">
        <div><strong>SOS</strong><span>Send emergency alert</span></div>
      </button>
      ${mapPanel()}
    </section>
    <section class="grid three" style="margin-top:16px">
      ${metric("Active Alerts", openAlerts.length)}
      ${metric("Trusted Contacts", state.contacts.length || "Ready")}
      ${metric("Verified Responders", verifiedResponders.length)}
    </section>
    <section class="grid two" style="margin-top:16px">
      ${alertList("Latest Alerts", state.alerts.slice(0, 4))}
      ${responderList("Nearby Responders", verifiedResponders.slice(0, 4))}
    </section>
  `;
}

function metric(label, value) {
  return `<article class="panel metric"><span>${label}</span><strong>${value}</strong></article>`;
}

function mapPanel() {
  return `
    <article class="panel map-visual">
      <div class="map-road"></div>
      <div class="map-road alt"></div>
      <span class="pin user"></span>
      <span class="pin one"></span>
      <span class="pin two"></span>
      <span class="pin three"></span>
      <div class="map-caption">
        <strong>Live assistance map</strong>
        <p>Location sharing is captured from the browser when an SOS alert is created.</p>
      </div>
    </article>
  `;
}

function renderSos() {
  return `
    ${viewHeader("Emergency SOS", "Designed for minimal interaction during distress situations.")}
    <section class="sos-zone">
      <button class="sos-button" id="quickSos">
        <div><strong>SOS</strong><span>Tap once to alert responders</span></div>
      </button>
      <article class="panel">
        <h3>Alert details</h3>
        <form class="form" id="sosForm">
          <label>Situation
            <textarea name="message" placeholder="Example: I feel unsafe while travelling."></textarea>
          </label>
          <label>Severity
            <select name="severity">
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
            </select>
          </label>
          <button class="btn danger" type="submit">Create SOS Alert</button>
        </form>
      </article>
    </section>
    <section style="margin-top:16px">${alertList("Your Alert History", state.alerts)}</section>
  `;
}

function renderContacts() {
  return `
    ${viewHeader("Trusted Contacts", "People who should be informed during emergencies.")}
    <section class="grid two">
      <article class="panel">
        <h3>Add contact</h3>
        <form class="form" id="contactForm">
          <label>Name <input name="name" required /></label>
          <label>Relation <input name="relation" placeholder="Friend, sister, parent" /></label>
          <label>Phone <input name="phone" required /></label>
          <label>Email <input name="email" type="email" /></label>
          <button class="btn primary" type="submit">Save Contact</button>
        </form>
      </article>
      <article class="panel">
        <h3>Saved contacts</h3>
        <div class="list">
          ${state.contacts.length ? state.contacts.map((contact) => `
            <div class="row">
              <div>
                <strong>${safe(contact.name)}</strong>
                <p>${safe(contact.relation)} · ${safe(contact.phone)}</p>
                <p>${safe(contact.email)}</p>
              </div>
              <button class="btn ghost" data-delete-contact="${contact.id}">Remove</button>
            </div>
          `).join("") : `<div class="empty">No emergency contacts yet.</div>`}
        </div>
      </article>
    </section>
  `;
}

function renderResources() {
  return `
    ${viewHeader("Safety Resources", "Safe zones, helplines, hospitals, and authority support points.")}
    <section class="grid two">
      ${resourceList("Available Help Points", state.resources)}
      ${mapPanel()}
    </section>
  `;
}

function renderResponderAlerts() {
  return `
    ${viewHeader("Nearby Emergency Alerts", "Accept requests and update response progress.")}
    ${alertList("Open Assistance Requests", state.alerts, true)}
  `;
}

function renderHistory() {
  return `
    ${viewHeader("Emergency History", "Track previous alerts, status changes, and assistance timelines.")}
    ${alertList("Your Incidents", state.alerts, true)}
  `;
}

function renderProfile() {
  const profile = state.user.profile || {};
  const isResponder = ["volunteer", "support"].includes(state.user.role);
  return `
    ${viewHeader("Safety Profile", "Keep important emergency and response details updated.")}
    <article class="panel">
      <form class="form" id="profileForm">
        <label>Phone <input name="phone" value="${safe(state.user.phone)}" /></label>
        <label>Address / Area <input name="address" value="${safe(profile.address)}" /></label>
        ${isResponder ? `
          <label>Coverage Area <input name="coverageArea" value="${safe(profile.coverageArea)}" /></label>
          <label>Skills <textarea name="skills">${safe(profile.skills)}</textarea></label>
          <label>Availability <input name="availability" value="${safe(profile.availability)}" /></label>
        ` : `
          <label>Blood Group <input name="bloodGroup" value="${safe(profile.bloodGroup)}" /></label>
          <label>Medical Notes <textarea name="medicalNotes">${safe(profile.medicalNotes)}</textarea></label>
          <label>Emergency Phrase <input name="emergencyPhrase" value="${safe(profile.emergencyPhrase)}" /></label>
          <label>Preferred Language <input name="preferredLanguage" value="${safe(profile.preferredLanguage)}" /></label>
        `}
        <button class="btn primary" type="submit">Update Profile</button>
      </form>
    </article>
  `;
}

function renderAdminAlerts() {
  return `
    ${viewHeader("Incident Monitoring", "Coordination-only visibility for emergency response.")}
    ${alertList("All Incidents", state.admin?.alerts || [], true)}
  `;
}

function renderAdminUsers() {
  const users = state.admin?.users || [];
  return `
    ${viewHeader("Users & Responders", "Verify volunteers and review platform participants.")}
    <article class="panel table-wrap">
      <table>
        <thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${users.map((user) => `
            <tr>
              <td><strong>${safe(user.name)}</strong><br /><span class="small">${safe(user.profile?.address || user.profile?.coverageArea || "")}</span></td>
              <td>${roleLabel(user.role)}</td>
              <td>${safe(user.email)}<br />${safe(user.phone)}</td>
              <td><span class="badge ${user.verified ? "green" : "yellow"}">${user.verified ? "Verified" : "Pending"}</span></td>
              <td>
                ${["volunteer", "support"].includes(user.role) ? `
                  <button class="btn ${user.verified ? "ghost" : "green"}" data-verify="${user.id}" data-value="${!user.verified}">
                    ${user.verified ? "Unverify" : "Verify"}
                  </button>
                ` : "No action"}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </article>
  `;
}

function alertList(title, alerts, detailed = false) {
  return `
    <article class="panel">
      <h3>${title}</h3>
      <div class="list">
        ${alerts.length ? alerts.map((alert) => `
          <div class="row">
            <div>
              <strong>${safe(alert.userName)} ${badge(alert.status)}</strong>
              <p>${safe(alert.message)} · ${safe(alert.severity)}</p>
              <p>${formatDate(alert.createdAt)} · ${safe(alert.location?.label)} (${Number(alert.location?.lat).toFixed(4)}, ${Number(alert.location?.lng).toFixed(4)})</p>
              ${alert.assignedResponderName ? `<p>Responder: ${safe(alert.assignedResponderName)}</p>` : ""}
              ${detailed ? `<p>${alert.timeline.map((item) => `${formatDate(item.at)}: ${safe(item.text)}`).join("<br />")}</p>` : ""}
            </div>
            ${alertActions(alert)}
          </div>
        `).join("") : `<div class="empty">No alerts found.</div>`}
      </div>
    </article>
  `;
}

function alertActions(alert) {
  const role = state.user.role;
  if (["volunteer", "support"].includes(role) && alert.status !== "closed") {
    return `
      <div class="actions">
        ${!alert.assignedResponderId ? `<button class="btn green" data-respond="${alert.id}" data-action="accept">Accept</button>` : ""}
        ${alert.assignedResponderId === state.user.id ? `
          <button class="btn primary" data-status="${alert.id}" data-value="en-route">En Route</button>
          <button class="btn primary" data-status="${alert.id}" data-value="assisting">Assisting</button>
          <button class="btn ghost" data-status="${alert.id}" data-value="closed">Close</button>
        ` : ""}
      </div>
    `;
  }
  if ((role === "user" && alert.userId === state.user.id && alert.status !== "closed") || role === "admin") {
    return `<button class="btn ghost" data-status="${alert.id}" data-value="closed">Close</button>`;
  }
  return "";
}

function responderList(title, responders) {
  return `
    <article class="panel">
      <h3>${title}</h3>
      <div class="list">
        ${responders.length ? responders.map((responder) => `
          <div class="row">
            <div>
              <strong>${safe(responder.name)}</strong>
              <p>${roleLabel(responder.role)} · ${safe(responder.profile?.coverageArea || "City network")}</p>
              <p>${safe(responder.phone)}</p>
            </div>
            <span class="badge green">Verified</span>
          </div>
        `).join("") : `<div class="empty">No verified responders available.</div>`}
      </div>
    </article>
  `;
}

function resourceList(title, resources) {
  return `
    <article class="panel">
      <h3>${title}</h3>
      <div class="list">
        ${resources.map((resource) => `
          <div class="row">
            <div>
              <strong>${safe(resource.name)}</strong>
              <p>${safe(resource.type)} · ${safe(resource.address)}</p>
              <p>${safe(resource.phone)} · ${safe(resource.hours)}</p>
            </div>
            <span class="badge">${safe(resource.type)}</span>
          </div>
        `).join("")}
      </div>
    </article>
  `;
}

async function getBrowserLocation() {
  if (!navigator.geolocation) {
    return { lat: 12.9716, lng: 77.5946, accuracy: 0, label: "Fallback demo location" };
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        label: "Live browser location"
      }),
      () => resolve({ lat: 12.9716, lng: 77.5946, accuracy: 0, label: "Fallback demo location" }),
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 10000 }
    );
  });
}

async function createAlert(form = {}) {
  try {
    showToast("Capturing location and sending SOS...");
    const location = await getBrowserLocation();
    const data = await api("/api/alerts", {
      method: "POST",
      body: JSON.stringify({
        message: form.message || "SOS emergency assistance requested",
        severity: form.severity || "critical",
        location
      })
    });
    state.alerts.unshift(data.alert);
    state.view = "history";
    renderApp();
    showToast("SOS alert sent to nearby responders.");
  } catch (error) {
    showToast(error.message);
  }
}

function bindEvents() {
  document.querySelector("#quickSos")?.addEventListener("click", () => createAlert());
  document.querySelector("#sosForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    createAlert(Object.fromEntries(new FormData(event.target)));
  });
  document.querySelector("#contactForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const data = await api("/api/contacts", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(event.target)))
      });
      state.contacts.push(data.contact);
      event.target.reset();
      renderApp();
      showToast("Emergency contact saved.");
    } catch (error) {
      showToast(error.message);
    }
  });
  document.querySelector("#profileForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target));
    const { phone, ...profile } = values;
    try {
      const data = await api("/api/me/profile", {
        method: "PATCH",
        body: JSON.stringify({ phone, profile })
      });
      state.user = data.user;
      localStorage.setItem("sheshieldUser", JSON.stringify(data.user));
      renderApp();
      showToast("Profile updated.");
    } catch (error) {
      showToast(error.message);
    }
  });
  document.querySelectorAll("[data-delete-contact]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(`/api/contacts/${button.dataset.deleteContact}`, { method: "DELETE" });
        state.contacts = state.contacts.filter((contact) => contact.id !== button.dataset.deleteContact);
        renderApp();
        showToast("Contact removed.");
      } catch (error) {
        showToast(error.message);
      }
    });
  });
  document.querySelectorAll("[data-respond]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(`/api/alerts/${button.dataset.respond}/respond`, {
          method: "PATCH",
          body: JSON.stringify({ action: button.dataset.action })
        });
        await loadData();
        renderApp();
        showToast("Response updated.");
      } catch (error) {
        showToast(error.message);
      }
    });
  });
  document.querySelectorAll("[data-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(`/api/alerts/${button.dataset.status}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: button.dataset.value })
        });
        await loadData();
        renderApp();
        showToast("Alert status updated.");
      } catch (error) {
        showToast(error.message);
      }
    });
  });
  document.querySelectorAll("[data-verify]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(`/api/admin/responders/${button.dataset.verify}/verify`, {
          method: "PATCH",
          body: JSON.stringify({ verified: button.dataset.value === "true" })
        });
        await loadData();
        renderApp();
        showToast("Responder verification updated.");
      } catch (error) {
        showToast(error.message);
      }
    });
  });
}

function renderApp() {
  if (!state.user) {
    renderAuth();
    return;
  }

  const view = state.view;
  const contentByView = {
    dashboard: renderDashboard,
    sos: renderSos,
    contacts: renderContacts,
    resources: renderResources,
    alerts: renderResponderAlerts,
    history: renderHistory,
    profile: renderProfile,
    adminAlerts: renderAdminAlerts,
    adminUsers: renderAdminUsers
  };

  renderShell((contentByView[view] || renderDashboard)());
  bindEvents();
}

async function boot() {
  if (!state.token) {
    renderAuth();
    return;
  }
  try {
    const data = await api("/api/me");
    state.user = data.user;
    await loadData();
    renderApp();
  } catch {
    clearSession();
    renderAuth();
  }
}

boot();
