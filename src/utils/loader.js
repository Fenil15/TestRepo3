module.exports = function loadRoutes(app) {
  try {
    const health = require("../routes/health");
    app.use(health);
  } catch (e) {
    // ignore if not present
  }
};
