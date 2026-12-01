export async function sendNativeFirebaseOtp(_fullPhone: string): Promise<void> {
  throw new Error('Native bridge is not used on web.');
}

export async function confirmNativeFirebaseOtp(_code: string): Promise<{ idToken: string }> {
  throw new Error('Native bridge is not used on web.');
}

export function FirebaseRecaptchaBridge() {
  return null;
}
