import { db, auth } from './firebase';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { AppUser, AppUserRole } from '../types';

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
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
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Fetch all logins from 'll1login' collection
export async function fetchLl1Logins(): Promise<AppUser[]> {
  const path = 'll1login';
  if (!auth.currentUser) {
    console.warn('Skipping fetchLl1Logins: User is not authenticated via Firebase Auth. Loading from cache if available.');
    try {
      const cached = localStorage.getItem('edumaster_users');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  }
  try {
    const colRef = collection(db, path);
    const snapshot = await getDocs(colRef);
    const result: AppUser[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      result.push({
        id: docSnap.id,
        email: data.email || docSnap.id,
        name: data.name || 'User',
        role: (data.role as AppUserRole) || 'Guru',
        createdAt: data.createdAt || data.lastLogin || new Date().toISOString(),
        allowedMenus: data.allowedMenus || undefined
      });
    });
    try {
      localStorage.setItem('edumaster_users', JSON.stringify(result));
    } catch (e) {
      console.warn('Failed to cache users:', e);
    }
    return result;
  } catch (error) {
    console.warn('Failed to fetch from Firestore ll1login, attempting cache fallback:', error);
    try {
      const cached = localStorage.getItem('edumaster_users');
      if (cached) return JSON.parse(cached);
    } catch {}
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

// Add or update a login mapping in 'll1login' collection
export async function saveLl1Login(user: AppUser): Promise<void> {
  const docId = user.email.trim().toLowerCase();
  const path = `ll1login/${docId}`;
  if (!auth.currentUser) {
    console.warn('Skipping saveLl1Login: User is not authenticated via Firebase Auth.');
    return;
  }
  try {
    const docRef = doc(db, 'll1login', docId);
    await setDoc(docRef, {
      id: docId,
      email: user.email.trim(),
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
      lastLogin: new Date().toISOString(),
      allowedMenus: user.allowedMenus || []
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Delete a login mapping in 'll1login' collection
export async function deleteLl1Login(email: string): Promise<void> {
  const docId = email.trim().toLowerCase();
  const path = `ll1login/${docId}`;
  if (!auth.currentUser) {
    console.warn('Skipping deleteLl1Login: User is not authenticated via Firebase Auth.');
    return;
  }
  try {
    const docRef = doc(db, 'll1login', docId);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Sync or register logged in user inside 'll1login' collection
export async function syncUserOnLogin(email: string, displayName: string): Promise<AppUser> {
  const docId = email.trim().toLowerCase();
  const path = `ll1login/${docId}`;
  
  const superadmins = [
    'ahmadrohman66@guru.sd.belajar.id',
    'ahmadfawzanrohman@gmail.com',
    'fasen.syl@gmail.com',
    'fazan.syl@gmail.com'
  ];

  const allowedAdmins = [
    'm.hodri36@admin.sd.belajar.id',
    'mohnaufan56@guru.sd.belajar.id'
  ];

  const allowedGurus = [
    'mohammadilyas69@guru.sd.belajar.id',
    'tayidatulbiroh97@guru.sd.belajar.id',
    'muhandokokuncoro99@guru.sd.belajar.id',
    'nurmadjid24@guru.sd.belajar.id',
    'homsiatulfalah10@guru.sd.belajar.id',
    'mohammadkurdi711@guru.sd.belajar.id'
  ];

  const emailLower = email.toLowerCase().trim();

  if (!auth.currentUser) {
    console.warn('Skipping syncUserOnLogin: User is not authenticated via Firebase Auth. Returning offline/bypass profile.');
    let role: AppUserRole = 'Guru';
    if (superadmins.includes(emailLower)) {
      role = 'Superadmin';
    } else if (allowedAdmins.includes(emailLower)) {
      role = 'Admin';
    }
    return {
      id: docId,
      email,
      name: displayName,
      role: role,
      createdAt: new Date().toISOString()
    };
  }
  
  try {
    const docRef = doc(db, 'll1login', docId);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      const data = docSnap.data();
      const userRole: AppUserRole = (data.role as AppUserRole) || (superadmins.includes(emailLower) ? 'Superadmin' : (allowedAdmins.includes(emailLower) ? 'Admin' : 'Guru'));
      
      // Attempt updating lastLogin timestamp
      try {
        await setDoc(docRef, { 
          id: docId,
          email: data.email || email,
          name: data.name || displayName,
          role: userRole,
          lastLogin: new Date().toISOString() 
        }, { merge: true });
      } catch (writeErr) {
        console.warn('Could not update lastLogin on Firestore:', writeErr);
      }

      return {
        id: docId,
        email: data.email || email,
        name: data.name || displayName,
        role: userRole,
        createdAt: data.createdAt || new Date().toISOString(),
        allowedMenus: data.allowedMenus || undefined
      };
    } else {
      // Create new user mapping ONLY if they are predefined superadmins or allowed teachers/admins.
      if (superadmins.includes(emailLower) || allowedAdmins.includes(emailLower) || allowedGurus.includes(emailLower)) {
        let role: AppUserRole = 'Guru';
        if (superadmins.includes(emailLower)) {
          role = 'Superadmin';
        } else if (allowedAdmins.includes(emailLower)) {
          role = 'Admin';
        }
        const newUser: AppUser = {
          id: docId,
          email: email,
          name: displayName,
          role: role,
          createdAt: new Date().toISOString()
        };
        
        try {
          await setDoc(docRef, {
            id: docId,
            email: email,
            name: displayName,
            role: role,
            createdAt: newUser.createdAt,
            lastLogin: new Date().toISOString()
          });
        } catch (createErr) {
          console.warn('Could not create user document on Firestore:', createErr);
        }
        
        return newUser;
      } else {
        throw new Error('NOT_IN_ALLOWED_LIST');
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_IN_ALLOWED_LIST') {
      throw error;
    }
    console.warn('syncUserOnLogin encountered an issue with Firestore, using fallback profile:', error);
    let fallbackRole: AppUserRole = 'Guru';
    if (superadmins.includes(emailLower)) {
      fallbackRole = 'Superadmin';
    } else if (allowedAdmins.includes(emailLower)) {
      fallbackRole = 'Admin';
    }
    return {
      id: docId,
      email,
      name: displayName,
      role: fallbackRole,
      createdAt: new Date().toISOString()
    };
  }
}
