import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app); /* CRITICAL: The app will break without this line */

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'll1login', 'connection-test-probe'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();


const getGoogleProvider = (withScopes: boolean) => {
  const prov = new GoogleAuthProvider();
  if (withScopes) {
    prov.addScope('https://www.googleapis.com/auth/spreadsheets');
  }
  return prov;
};

let isSigningIn = false;
let cachedAccessToken: string | null = null;

// Initialize auth state listener. Call this on app load.
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (connectionMethod === 'apps_script') {
        cachedAccessToken = 'apps_script_token';
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // If there's a user but no cached token (e.g. page refresh),
        // we might need to sign in again to get a fresh token or trigger sign-in.
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Must be called from a button click or user interaction
export const googleSignIn = async (withScopes: boolean = true): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const providerWithScopes = getGoogleProvider(withScopes);
    const result = await signInWithPopup(auth, providerWithScopes);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    
    cachedAccessToken = credential?.accessToken || 'apps_script_token';
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    if (error?.code === 'auth/cancelled-popup-request' || error?.code === 'auth/popup-closed-by-user') {
      console.warn('Google sign-in popup was cancelled or closed by the user:', error.code);
      return null;
    }
    console.error('Sign in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};
