import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  const { order } = await req.json();

  // Connect this to Resend, SendGrid, Mailgun, or your preferred email provider.
  // Keep provider API keys in Supabase function secrets, never in frontend .env files.
  console.log("New Maque Printing Hub order", {
    reference: order?.reference_number,
    customer: order?.customer_name,
    file: order?.file_name,
    total: order?.estimated_cost,
  });

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
