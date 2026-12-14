import { FirebaseError } from 'firebase/app'

export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/email-already-in-use':
        return 'An account already exists for that email. Try signing in instead.'
      case 'auth/invalid-email':
        return 'Enter a valid email address.'
      case 'auth/invalid-credential':
        return 'Email or password is incorrect.'
      case 'auth/user-disabled':
        return 'This account has been disabled. Contact an administrator.'
      case 'auth/weak-password':
        return 'Choose a stronger password with at least 8 characters.'
      case 'auth/too-many-requests':
        return 'Too many attempts. Wait a little and try again.'
      case 'auth/network-request-failed':
        return 'Could not reach Firebase. Check your internet connection and try again.'
      case 'auth/operation-not-allowed':
        return 'Email and password sign-in is not enabled in Firebase Authentication.'
      case 'auth/unauthorized-domain':
        return 'This site is not authorized in Firebase Authentication. Add its domain in Firebase Console.'
      case 'permission-denied':
        return "Firebase denied this Firestore request. Check that the signed-in user can read this data and that the published rules match firestore.rules."
      case 'storage/unauthorized':
        return 'Firebase Storage denied this upload. Deploy the Storage rules and try again.'
      default:
        return error.message || 'Firebase could not complete this request. Please try again.'
    }
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'An unexpected error occurred. Please try again.'
}
