/**
 * Try the Chowdeck Relay API from your computer: wallet balance, virtual account, and one quote.
 *   npm run chowdeck:quote -- "Iba Road, Ojo" "LASU main gate"
 *   npm run chowdeck:quote -- 6.4669,3.1990 6.4890,3.1830        (lat,lng pairs)
 * Reads CHOWDECK_API_KEY from .env.local. Prints Chowdeck's raw responses.
 */
try {
  process.loadEnvFile(".env.local");
} catch {
  // Use real environment variables.
}

const key = process.env.CHOWDECK_API_KEY;
// Test keys only work on the sandbox host; live keys on api.chowdeck.com.
const base = (process.env.CHOWDECK_API_BASE || (key?.startsWith("sk_test_") ? "https://console-api.chowdeck.com" : "https://api.chowdeck.com")).replace(/\/$/, "");
if (!key) {
  console.error("CHOWDECK_API_KEY is not set. Add it to .env.local first.");
  process.exit(1);
}

function place(arg: string, prefix: "source" | "destination") {
  const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(arg);
  return m ? { [`${prefix}_address`]: { latitude: Number(m[1]), longitude: Number(m[2]) } } : { [`${prefix}_address_string`]: arg };
}

async function call(path: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  console.log(`\n${body ? "POST" : "GET"} ${path} → HTTP ${res.status}\n${text}`);
}

const [from = "Iba Road, Ojo, Lagos", to = "LASU main gate", value] = process.argv.slice(2);
async function main() {
  await call("/relay/wallet/balance");
  await call("/relay/wallet/virtual-account");
  await call("/relay/delivery/fee", { ...place(from, "source"), ...place(to, "destination"), ...(value ? { estimated_order_amount: Number(value) } : {}) });
}

main();
