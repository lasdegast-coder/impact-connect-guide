import type { TextKey } from "./i18n";

// A simple check before we ask Supabase to send an email: something@something.something.
export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

// The address the email link brings the student back to: this page, without any leftover
// tokens or parameters in the address.
export function redirectUrl(location: { origin: string; pathname: string }): string {
  return `${location.origin}${location.pathname}`;
}

// Turns a Supabase login error into the friendly text to show. Only the error's status and
// code are looked at. The student never sees raw error text.
export function loginErrorKey(error: { status?: number; code?: string } | null | undefined): TextKey {
  if (!error) return "loginFailed";
  if (error.status === 429 || error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
    return "loginRateLimited";
  }
  if (error.code === "validation_failed" || error.code === "email_address_invalid") {
    return "loginInvalidEmail";
  }
  return "loginFailed";
}

export function codeErrorKey(error: { status?: number; code?: string } | null | undefined): TextKey {
  if (!error) return "loginFailed";
  if (error.status === 429) return "loginRateLimited";
  if (error.code === "otp_expired" || error.code === "otp_disabled" || error.status === 403 || error.status === 401) {
    return "loginCodeInvalid";
  }
  return "loginFailed";
}
