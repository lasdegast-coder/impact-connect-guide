import { getConfig } from "./supabase";

// The file names the sync gives a logo: the programme's ID and a fingerprint of the picture
// (supabase/functions/sync/logos.ts). Anything else is not a logo of ours.
const LOGO_FILE = /^[A-Z]+-[0-9]+-[0-9a-f]{12}\.(png|jpg|webp|gif|ico)$/;

// Where the browser finds a logo: the public bucket "logos" of this website's own Supabase project.
// Null when there is no logo, or no Supabase project (the demo page).
export function logoAddress(path: string | null | undefined, supabaseUrl: string | null = projectUrl()): string | null {
  if (!path || !supabaseUrl || !LOGO_FILE.test(path)) return null;
  return `${supabaseUrl}/storage/v1/object/public/logos/${path}`;
}

function projectUrl(): string | null {
  try {
    return getConfig().supabaseUrl;
  } catch {
    return null;
  }
}
