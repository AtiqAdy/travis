function retentionDays(value) {
  const days = Number(value || 0);
  if (!Number.isInteger(days) || (days !== 0 && days < 30)) {
    throw new Error("RAW_RETENTION_DAYS must be 0 (keep everything) or a whole number of at least 30.");
  }
  return days;
}

export function loadConfig(env = process.env) {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters. See .env.example.");
  }
  return {
    port: Number(env.API_PORT) || 4000,
    jwtSecret: env.JWT_SECRET,
    deviceKey: env.DEVICE_API_KEY || "",
    webUrl: (env.WEB_URL || "http://localhost:4200").replace(/\/$/, ""),
    // Days to keep raw readings (hourly summaries are always kept). 0 = keep everything.
    rawDays: retentionDays(env.RAW_RETENTION_DAYS),
    allowSimulate: env.ALLOW_SIMULATE === "true",
    trustProxy: Number(env.TRUST_PROXY) || 0,
    admin: { email: env.ADMIN_EMAIL || "", password: env.ADMIN_PASSWORD || "" },
    smtp: env.SMTP_HOST
      ? {
          host: env.SMTP_HOST,
          port: Number(env.SMTP_PORT) || 587,
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
          from: env.SMTP_FROM || env.SMTP_USER,
        }
      : null,
    db: dbConfig(env),
  };
}

export function dbConfig(env = process.env) {
  return {
    host: env.DB_HOST || "127.0.0.1",
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || "travis",
    password: env.DB_PASSWORD || "",
    database: env.DB_NAME || "travis",
    // "Today" and the hourly charts use this offset (Malaysia is +08:00)
    timezone: env.DB_TIMEZONE || "+08:00",
  };
}
