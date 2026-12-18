import { createClient } from "@/lib/supabase/server";

export async function getDefaultShop() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shops")
    .select("*")
    .eq("slug", "muscat-bazar")
    .single();

  if (error || !data) {
    throw new Error("Default shop 'muscat-bazar' not found in database.");
  }

  return data;
}
