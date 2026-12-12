const path = require("path");
const express = require("express");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BLOCKED = new Set(["/server.js", "/package.json", "/package-lock.json", "/supabase-setup.sql"]);

app.use((req, res, next) => {
  if (BLOCKED.has(req.path)) return res.status(404).end();
  next();
});

app.use(express.static(__dirname, { dotfiles: "ignore" }));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Academic Tracker running at http://0.0.0.0:${PORT}`);
});
