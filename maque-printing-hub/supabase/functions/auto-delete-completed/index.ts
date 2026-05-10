import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async () => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const cutoff = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30).toISOString();
  const { data: orders, error } = await supabase
    .from("orders")
    .select("id,file_path,proof_path")
    .eq("order_status", "Completed")
    .eq("auto_delete_enabled", true)
    .lt("updated_at", cutoff);

  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  for (const order of orders || []) {
    await supabase.storage.from("print-files").remove([order.file_path]);
    if (order.proof_path) await supabase.storage.from("payment-proofs").remove([order.proof_path]);
    await supabase.from("orders").delete().eq("id", order.id);
  }

  return new Response(JSON.stringify({ deleted: orders?.length || 0 }), {
    headers: { "Content-Type": "application/json" },
  });
});
