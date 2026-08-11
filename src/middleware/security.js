module.exports = function applySecurity(app) {
  // Minimal, dependency-free security headers that won't break existing pages
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    // Avoid strict CSP here to not block inline scripts present in HTML
    next();
  });
};
