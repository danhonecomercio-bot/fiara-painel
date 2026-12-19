import "server-only";
import { createServiceClient } from "../supabase/admin";

export const PRINTS_BUCKET = "swipe-prints";

// Sobe o print no bucket público swipe-prints e devolve a URL pública.
export async function uploadCheckoutPrint(path: string, bytes: Uint8Array, contentType: string) {
  const storage = createServiceClient().storage.from(PRINTS_BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`Falha ao subir o print: ${error.message}`);
  return storage.getPublicUrl(path).data.publicUrl;
}
