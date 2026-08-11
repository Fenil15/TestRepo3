const path = require("path");
const express = require("express");
require("dotenv").config();

const applySecurity = require("./middleware/security");
const applySession = require("./middleware/session");
const loadRoutes = require("./utils/loader");

const app = express();

// Security headers and basic hardening (no external deps)
applySecurity(app);

// Sessions (cookies are HttpOnly, Secure, SameSite=strict)
applySession(app);

// Parse bodies for form/json handlers
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Serve static files from repo root (same as original server.js)
app.use(express.static(path.join(__dirname, "..")));
app.use("/public", express.static(path.join(process.cwd(), "public")));

// Existing tiny JSON API preserved
app.get("/api/user", (req, res) => {
  res.json({ name: process.env.USER_NAME || "Guest" });
});

// Auth routes and admin
try { app.use(require("./routes/public/auth")); } catch (_) {}
try { app.use(require("./routes/admin/static")); } catch (_) {}

// Auto-load routes from src/routes (e.g., /health)
loadRoutes(app, path.join(__dirname, "routes"));

module.exports = app;
