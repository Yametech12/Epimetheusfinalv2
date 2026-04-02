import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  signInWithPopup, 
  signOut, 
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail
} from 'firebase/auth';
import { auth, googleProvider, db, OperationType, handleFirestoreError } from '../lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';

// Force prompt to select account every time for better UX
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

interface UserData {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  bio?: string;
  contactInfo?: {
    phone?: string;
    instagram?: string;
    twitter?: string;
  };
  role: 'user' | 'admin';
  createdAt: any;
}

interface AuthContextType {
  user: User | null;
  userData: UserData | null;
  loading: boolean;
  signInWithGoogle: (rememberMe?: boolean) => Promise<void>;
  signInWithEmail: (email: string, pass: string, rememberMe?: boolean) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, name: string, rememberMe?: boolean) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (data: { displayName?: string, photoURL?: string }) => Promise<void>;
  updateUserData: (data: Partial<UserData>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      setUser(firebaseUser);
      
      if (firebaseUser) {
        try {
          // Fetch additional user data from Firestore
          const { doc, getDoc, setDoc, serverTimestamp } = await import('firebase/firestore');
          const userRef = doc(db, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userRef);
          
          if (userSnap.exists()) {
            setUserData(userSnap.data() as UserData);
          } else {
            // Create initial user data if it doesn't exist
            const initialData: UserData = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName,
              photoURL: firebaseUser.photoURL,
              role: firebaseUser.email === 'oraclemaster41@gmail.com' ? 'admin' : 'user',
              createdAt: serverTimestamp()
            };
            await setDoc(userRef, initialData);
            setUserData(initialData);
          }
        } catch (error) {
          console.error("Error fetching user data:", error);
        }
      } else {
        setUserData(null);
      }
      
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const updateUserProfile = async (data: { displayName?: string, photoURL?: string }) => {
    if (user) {
      // Only call Firebase updateProfile if it's not a massive base64 string
      // Firebase Auth has a strict limit on photoURL length
      if (!data.photoURL || !data.photoURL.startsWith('data:image/')) {
        await updateProfile(user, data);
      }
      
      // Update userData state to trigger re-renders for components using it
      if (userData) {
        setUserData({ ...userData, ...data });
      }

      // Mutate the user object directly to preserve prototype methods
      if (data.photoURL !== undefined) {
        Object.defineProperty(user, 'photoURL', {
          value: data.photoURL,
          writable: true,
          configurable: true
        });
      }
      if (data.displayName !== undefined) {
        Object.defineProperty(user, 'displayName', {
          value: data.displayName,
          writable: true,
          configurable: true
        });
      }
      
      // We don't need to call setUser because updating userData will trigger a re-render
      // of the AuthProvider, which will pass down the mutated user object.
      // But just in case, we can trigger a re-render with a dummy state if needed.
      // Since we update userData above, it's sufficient.
    }
  };

  const signInWithGoogle = async (_rememberMe: boolean = true) => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (
        error.code === 'auth/popup-closed-by-user' ||
        error.code === 'auth/cancelled-popup-request'
      ) {
        throw error; // Let UI handle it
      }

      if (error.code === 'auth/popup-blocked') {
        console.error("Popup blocked by browser. Please allow popups for this site or try clicking the button again.");
        throw error;
      }

      if (error.code === 'auth/unauthorized-domain') {
        const currentDomain = window.location.hostname;
        toast.error(`Domain "${currentDomain}" is not authorized. Please add it to your Firebase Console under Authentication > Settings > Authorized domains.`);
        console.error(`Domain "${currentDomain}" is not authorized in Firebase Console.`);
        throw error;
      }

      console.error("Error signing in with Google:", error);
      throw error;
    }
  };

  const signInWithEmail = async (email: string, pass: string, _rememberMe: boolean = true) => {
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (error) {
      console.error("Error signing in with email:", error);
      throw error;
    }
  };

  const signUpWithEmail = async (email: string, pass: string, name: string, _rememberMe: boolean = true) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      if (userCredential.user) {
        await updateProfile(userCredential.user, { displayName: name });
        // Force a state update with the new display name
        setUser({ ...userCredential.user, displayName: name } as User);
      }
    } catch (error) {
      console.error("Error signing up with email:", error);
      throw error;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      console.error("Error sending password reset email:", error);
      throw error;
    }
  };

  const updateUserData = async (data: Partial<UserData>) => {
    if (user) {
      try {
        const userRef = doc(db, 'users', user.uid);
        await setDoc(userRef, data, { merge: true });
        setUserData(prev => prev ? { ...prev, ...data } : null);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        throw error;
      }
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ user, userData, loading, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, logout, updateUserProfile, updateUserData }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
