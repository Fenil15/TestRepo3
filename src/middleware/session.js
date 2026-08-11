const session = require("express-session");

function applySession(app) {
  const secret = process.env.SESSION_SECRET || "dev-secret-change-me";
  app.set("trust proxy", 1);
  app.use(
    session({
      name: "sid",
      secret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: true,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
    })
  );
}

module.exports = applySession;
