const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { app } = require("electron");

function getConfigPath() {
  return path.join(app.getPath("userData"), "config.json");
}

function hashPin(pin, salt) {
  return crypto.pbkdf2Sync(pin, salt, 100000, 64, "sha512").toString("hex");
}

function hasAccountSetUp() {
  return fs.existsSync(getConfigPath());
}

function createAccount(bossName, pin) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPin(pin, salt);
  const data = { bossName, salt, hash };
  fs.writeFileSync(getConfigPath(), JSON.stringify(data, null, 2), "utf-8");
  return { ok: true };
}

function verifyPin(pin) {
  if (!hasAccountSetUp()) return { ok: false, message: "No account set up yet." };
  const data = JSON.parse(fs.readFileSync(getConfigPath(), "utf-8"));
  const attemptHash = hashPin(pin, data.salt);
  const ok = crypto.timingSafeEqual(Buffer.from(attemptHash, "hex"), Buffer.from(data.hash, "hex"));
  return { ok, bossName: ok ? data.bossName : undefined };
}

function getBossName() {
  if (!hasAccountSetUp()) return null;
  const data = JSON.parse(fs.readFileSync(getConfigPath(), "utf-8"));
  return data.bossName;
}

module.exports = { hasAccountSetUp, createAccount, verifyPin, getBossName };
