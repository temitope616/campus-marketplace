/** VAPID public key (safe to expose — browsers need it to subscribe). The private key stays in VAPID_PRIVATE_KEY. */
export const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "BNCJYuGvMLmXJ5mZ8ykeA4vY2OXQHaQRZBXvpec2E7aAmKTP7pnl7FGW1G9mMRuRZ8QRXYLz8g3C7sxMjIyeX7M";
