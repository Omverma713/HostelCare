const mongoose = require("mongoose");

/**
 * Escapes all RegExp metacharacters in user-supplied search strings to prevent ReDoS.
 */
function escapeRegex(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Strips MongoDB operator keys ($...) and dotted keys from objects in-place (Express 5 safe).
 */
function sanitizeNoSqlInPlace(target, depth = 0) {
  if (!target || typeof target !== "object" || depth > 12) return target;

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      sanitizeNoSqlInPlace(target[i], depth + 1);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (
      key.startsWith("$") ||
      key.includes(".") ||
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype"
    ) {
      delete target[key];
      continue;
    }
    const val = target[key];
    if (val && typeof val === "object") {
      sanitizeNoSqlInPlace(val, depth + 1);
    }
  }
  return target;
}

/**
 * Returns a trimmed string only if the input is actually a string, otherwise null.
 */
function asCleanString(value, { trim = true, maxLength = 0 } = {}) {
  if (typeof value !== "string") return null;
  let out = trim ? value.trim() : value;
  if (maxLength > 0 && out.length > maxLength) {
    out = out.slice(0, maxLength);
  }
  return out;
}

function isValidObjectId(value) {
  return typeof value === "string" && mongoose.Types.ObjectId.isValid(value);
}

function escapeHtml(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

module.exports = {
  escapeRegex,
  sanitizeNoSqlInPlace,
  asCleanString,
  isValidObjectId,
  escapeHtml,
};
