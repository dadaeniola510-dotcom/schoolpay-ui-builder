/** "live" when the server holds a live Paystack key, otherwise "test". */
export function paystackMode(): "live" | "test" {
  return (process.env["PAYSTACK_SECRET_KEY"] ?? "").trim().startsWith("sk_live_") ? "live" : "test";
}
