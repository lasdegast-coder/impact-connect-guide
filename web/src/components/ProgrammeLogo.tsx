import { useState } from "react";
import { logoAddress } from "../logos";

// A programme's logo: the copy the sync keeps in Supabase, never a picture from the programme's
// own website. Without a logo, or when it doesn't load, the first letter of the name stands in its
// place, so every card and tracker row looks the same. The name is always written next to it, so
// the picture itself says nothing to a screen reader.
export function ProgrammeLogo({ path, name, size }: { path: string | null | undefined; name: string; size: "card" | "small" }) {
  const address = logoAddress(path);
  const [failed, setFailed] = useState(false);
  if (!address || failed) {
    return (
      <span className={`logo logo-${size} logo-letter`} aria-hidden="true">
        {name.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return <img className={`logo logo-${size}`} src={address} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}
