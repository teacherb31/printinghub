import { ACCEPTED_FILES, MAX_FILE_SIZE } from "./constants";
import { supabase } from "./supabase";

export function validatePrintFile(file) {
  if (!file) return "Please choose a file to print.";
  if (!ACCEPTED_FILES[file.type]) return "Only JPG, PNG, PDF, and DOCX files are allowed.";
  if (file.size > MAX_FILE_SIZE) return "Maximum file size is 50MB.";
  return "";
}

export function createReferenceNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const random = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();
  return `MPH-${date}-${random.slice(0, 6)}`;
}

export function buildStorageName(reference, file) {
  const extension = file.name.split(".").pop()?.toLowerCase() || "file";
  const safeName = file.name
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 60);
  return `${reference}/${Date.now()}-${safeName}.${extension}`;
}

export async function uploadToBucket(bucket, path, file) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function createSignedDownload(path) {
  const { data, error } = await supabase.storage.from("print-files").createSignedUrl(path, 60 * 10);
  if (error) throw error;
  return data.signedUrl;
}

export async function createProofSignedDownload(path) {
  const { data, error } = await supabase.storage.from("payment-proofs").createSignedUrl(path, 60 * 10);
  if (error) throw error;
  return data.signedUrl;
}
