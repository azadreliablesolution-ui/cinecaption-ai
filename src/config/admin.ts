// Initial Owner / Super Admin Gmail.
// NOTE: This client constant is ONLY for UI visibility (showing/hiding the Admin button).
// Actual authorization is enforced strictly by backend Firebase ID token verification
// AND hardened Firestore Security Rules.
export const OWNER_ADMIN_EMAIL = 'azad.reliablesolution@gmail.com';

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
}
