import {
  hostbillClient,
  hostbillReads,
} from "../supabase/functions/_shared/hostbill.ts";
const required = ["HOSTBILL_API_URL", "HOSTBILL_API_ID", "HOSTBILL_API_KEY"];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.log(
    JSON.stringify({ connected: false, missing, productionReady: false }),
  );
  process.exitCode = 1;
} else {
  try {
    const client = hostbillClient({
      endpoint: process.env.HOSTBILL_API_URL,
      apiId: process.env.HOSTBILL_API_ID,
      apiKey: process.env.HOSTBILL_API_KEY,
    });
    const data = await client("getAPIMethods");
    const methods = Array.isArray(data.methods) ? data.methods : [];
    const missingMethods = hostbillReads.filter((k) => !methods.includes(k));
    console.log(
      JSON.stringify({
        connected: true,
        missingMethods,
        readOnlyReady: missingMethods.length === 0,
        productionReady: false,
      }),
    );
    if (missingMethods.length) process.exitCode = 1;
  } catch {
    console.error(
      "HostBill preflight failed; verify server configuration and API permissions.",
    );
    process.exitCode = 1;
  }
}
