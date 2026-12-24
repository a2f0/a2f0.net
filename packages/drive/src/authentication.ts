import type { Tearleads } from "@tearleads/client-sdk";

type AuthenticationSession = Pick<
  Tearleads["session"],
  "userIdAcknowledged" | "registerIdentity" | "login"
>;

/** Imported and previously acknowledged identities must never auto-register. */
export function needsRegistration(
  session: Pick<AuthenticationSession, "userIdAcknowledged">,
  imported: boolean,
): boolean {
  return !imported && !session.userIdAcknowledged;
}

/**
 * Registers a new identity with the legal terms revision its owner agreed to,
 * then signs in. Nothing registers without that agreement.
 */
export async function authenticateDrive(
  session: AuthenticationSession,
  imported: boolean,
  acceptedLegalTermsVersion: string | null,
  cancelled: () => boolean,
): Promise<boolean | null> {
  let challenge: string | undefined;
  if (needsRegistration(session, imported)) {
    if (!acceptedLegalTermsVersion)
      throw new Error(
        "Agree to the Tearleads terms in Your identity to connect this drive.",
      );
    const registration = await session.registerIdentity({
      acceptedLegalTermsVersion,
    });
    if (registration && "challenge" in registration)
      challenge = registration.challenge;
  }
  if (cancelled()) return null;
  return session.login(challenge);
}
