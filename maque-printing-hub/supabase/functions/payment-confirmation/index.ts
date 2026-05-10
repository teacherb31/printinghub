import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  const { order } = await req.json();

  // Connect this to an email or SMS provider such as Twilio, Semaphore, or Vonage.
  // Triggered by the admin dashboard when payment_status is set to Paid.
  console.log("Payment confirmed", {
    reference: order?.reference_number,
    customer: order?.customer_name,
    contact: order?.contact_number,
  });

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
