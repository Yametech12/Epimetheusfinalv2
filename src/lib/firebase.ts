import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, EmailAuthProvider, setPersistence, browserLocalPersistence } from "firebase/auth";
import { initializeFirestore, getDocFromServer, doc, enableNetwork, memoryLocalCache } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAnalytics } from "firebase/analytics";

// Import the Firebase configuration from the root directory using the alias
import firebaseConfig from "@/firebase-applet-config.json";

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Set persistence early to help with storage access in some browsers
if (typeof window !== "undefined") {
  setPersistence(auth, browserLocalPersistence).catch(err => console.error("Failed to set persistence:", err));
}

const firestoreDatabaseId = (firebaseConfig as any).firestoreDatabaseId;

// Initialize Firestore with long polling and memory cache to prevent Unexpected state errors on reload
export const db = initializeFirestore(app, {
  localCache: memoryLocalCache(),
  experimentalForceLongPolling: true,
}, firestoreDatabaseId && firestoreDatabaseId !== "(default)" ? firestoreDatabaseId : undefined);

// Explicitly ensure the network is enabled
enableNetwork(db).catch(err => console.error("Failed to enable network:", err));

export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
export const emailProvider = new EmailAuthProvider();

// --- Mandatory Firestore Error Handling ---
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
// ------------------------------------------

// Test connection to Firestore
async function testConnection() {
  try {
    // Attempt to fetch a document directly from the server
    await getDocFromServer(doc(db, '_health_check_', 'ping'));
    // console.log("✅ Firestore connection successful.");
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
      // console.log("✅ Firestore is ONLINE (received expected permission denied).");
      return;
    }

    console.error("❌ Firestore connection test failed.");
    console.error("Error Code:", error?.code);
    console.error("Error Message:", error?.message);
    
    if (error?.message?.includes('offline')) {
      console.error("CRITICAL ACTION REQUIRED:");
      console.error(`1. Open https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore`);
      console.error("2. If you see a 'Create Database' button, YOU MUST CLICK IT.");
      console.error("3. Ensure you choose 'Start in test mode' or 'Start in production mode'.");
      console.error("4. If the database already exists, check if the API Key is restricted in Google Cloud Console.");
    }
  }
}

// Run test with a slight delay to allow network stack to warm up
if (typeof window !== "undefined") {
  setTimeout(() => {
    testConnection().catch(err => console.error("Firestore test connection error:", err));
  }, 2000);
}

if (typeof window !== "undefined" && (firebaseConfig as any).measurementId) {
  try {
    getAnalytics(app);
  } catch (error) {
    console.warn("Firebase Analytics failed to initialize:", error);
  }
}
