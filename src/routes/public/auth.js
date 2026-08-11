const path = require("path");
const fs = require("fs");
const express = require("express");
const { limitAuth } = require("../../utils/ratelimit");
const { csrfProtection, injectCsrfToken } = require("../../middleware/csrf");
const { findByEmail } = require("../../models/user");
const { verifyPassword } = require("../../utils/passwords");

const router = express.Router();

router.use(express.urlencoded({ extended: false }));
router.use(express.json());

// Serve login page with CSRF token injected
router.get("/auth/login", csrfProtection, (req, res) => {
  const loginPath = path.join(__dirname, "../../../admin/login.html");
  let html = fs.readFileSync(loginPath, "utf8");
  html = injectCsrfToken(html, req.csrfToken());
  res.type("html").send(html);
});

// Login endpoint (rate-limited)
router.post("/auth/login", limitAuth, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Missing email or password" });
  const user = await findByEmail(String(email).toLowerCase());
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  req.session.user = { id: user.id, email: user.email, role: user.role };
  res.json({ ok: true, role: user.role });
});

router.post("/auth/logout", csrfProtection, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("sid");
    res.json({ ok: true });
  });
});

module.exports = router;
