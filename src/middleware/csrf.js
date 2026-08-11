const csurf = require(csurf);

// Session-based CSRF protection (requires express-session before this)
const csrfProtection = csurf({ cookie: false });

// Helper to embed token into HTML by replacing a placeholder
function injectCsrfToken(html, token) {
  return html.replace(/\{\{CSRF_TOKEN\}\}/g, token);
}

module.exports = { csrfProtection, injectCsrfToken };
