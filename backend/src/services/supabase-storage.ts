import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let supabaseInstance: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (supabaseInstance) return supabaseInstance;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Invalid Supabase config: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  }
  supabaseInstance = createClient(url, key);
  return supabaseInstance;
}

export async function uploadToSupabase(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
  bucket = "product-images"
): Promise<{ path: string } | { error: string }> {
  try {
    const fileExt = fileName.split(".").pop();
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;

    const { data, error } = await getSupabase().storage.from(bucket).upload(uniqueName, fileBuffer, {
      cacheControl: "3600",
      upsert: false,
      contentType: mimeType,
    });

    if (error) {
      console.error("Supabase upload error:", error);
      return { error: error.message };
    }
    return { path: data.path };
  } catch (error) {
    console.error("Upload error:", error);
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export async function deleteFromSupabase(
  filePath: string,
  bucket = "product-images"
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!filePath || filePath.includes("placeholder.svg") || filePath.startsWith("http")) {
      return { success: true };
    }
    const { error } = await getSupabase().storage.from(bucket).remove([filePath]);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}
