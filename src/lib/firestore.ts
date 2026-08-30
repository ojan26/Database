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

// Fetch all logins from 'll1login' collection with robust cache synchronization
export async function fetchLl1Logins(): Promise<AppUser[]> {
  const path = 'll1login';
  
  // Read existing cached users first as baseline
  let cachedUsers: AppUser[] = [];
  try {
    const cached = localStorage.getItem('edumaster_users');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) cachedUsers = parsed;
    }
  } catch (e) {
    console.warn('Failed to parse cached users:', e);
  }

  try {
    const colRef = collection(db, path);
    const snapshot = await getDocs(colRef);
    const dbResult: AppUser[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      const email = (data.email || docSnap.id || '').trim().toLowerCase();
      dbResult.push({
        id: docSnap.id,
        email: email,
        name: data.name || 'User',
        role: (data.role as AppUserRole) || 'Guru',
        createdAt: data.createdAt || data.lastLogin || new Date().toISOString(),
        lastLogin: data.lastLogin,
        password: data.password,
        allowedMenus: data.allowedMenus || undefined
      });
    });

    // Merge Firestore results with local cache to prevent dropping offline or newly created users
    const mergedMap = new Map<string, AppUser>();
    
    // First seed with cached users
    cachedUsers.forEach(u => {
      if (u && u.email) {
        mergedMap.set(u.email.toLowerCase(), u);
      }
    });

    // Overwrite / enhance with Firestore users
    dbResult.forEach(u => {
      if (u && u.email) {
        const existing = mergedMap.get(u.email.toLowerCase());
        mergedMap.set(u.email.toLowerCase(), {
          ...existing,
          ...u,
          // Preserve local password if Firestore doc omitted it
          password: u.password || existing?.password
        });
      }
    });

    const finalUsers = Array.from(mergedMap.values());
    if (finalUsers.length > 0) {
      try {
        localStorage.setItem('edumaster_users', JSON.stringify(finalUsers));
      } catch (e) {
        console.warn('Failed to cache users to localStorage:', e);
      }
      return finalUsers;
    }

    return dbResult;
  } catch (error) {
    console.warn('Failed to fetch from Firestore ll1login, returning local cache:', error);
    if (cachedUsers.length > 0) {
      return cachedUsers;
    }
    return [];
  }
}

// Add or update a login mapping in 'll1login' collection and immediate local cache
export async function saveLl1Login(user: AppUser): Promise<void> {
  const emailLower = user.email.trim().toLowerCase();
  const docId = emailLower;
  const path = `ll1login/${docId}`;
  
  // Immediately persist to localStorage to guarantee offline availability
  try {
    const raw = localStorage.getItem('edumaster_users');
    let currentUsers: AppUser[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(currentUsers)) currentUsers = [];
    
    const index = currentUsers.findIndex(u => u?.email && u.email.toLowerCase() === emailLower);
    const updatedUserObj: AppUser = {
      ...user,
      id: docId,
      email: emailLower,
      createdAt: user.createdAt || new Date().toISOString(),
      lastLogin: user.lastLogin || new Date().toISOString()
    };
    
    if (index >= 0) {
      currentUsers[index] = { ...currentUsers[index], ...updatedUserObj };
    } else {
      currentUsers.push(updatedUserObj);
    }
    
    localStorage.setItem('edumaster_users', JSON.stringify(currentUsers));
  } catch (e) {
    console.warn('Failed to update local user cache in saveLl1Login:', e);
  }

  // Persist to Firestore
  try {
    const docRef = doc(db, 'll1login', docId);
    const dataToSave: any = {
      id: docId,
      email: emailLower,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt || new Date().toISOString(),
      lastLogin: user.lastLogin || new Date().toISOString(),
      allowedMenus: user.allowedMenus || []
    };
    if (user.password !== undefined && user.password !== '') {
      dataToSave.password = user.password;
    }
    await setDoc(docRef, dataToSave, { merge: true });
  } catch (error) {
    console.warn('Could not save user to Firestore ll1login, saved locally only:', error);
  }
}

// Delete a login mapping in 'll1login' collection and local cache
export async function deleteLl1Login(email: string): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  const docId = emailLower;
  
  // Immediately remove from localStorage
  try {
    const raw = localStorage.getItem('edumaster_users');
    if (raw) {
      let currentUsers: AppUser[] = JSON.parse(raw);
      if (Array.isArray(currentUsers)) {
        currentUsers = currentUsers.filter(u => u?.email && u.email.toLowerCase() !== emailLower);
        localStorage.setItem('edumaster_users', JSON.stringify(currentUsers));
      }
    }
  } catch (e) {
    console.warn('Failed to update local user cache in deleteLl1Login:', e);
  }

  try {
    const docRef = doc(db, 'll1login', docId);
    await deleteDoc(docRef);
  } catch (error) {
    console.warn('Could not delete user from Firestore ll1login:', error);
  }
}

const SUPERADMIN_EMAILS = [
  'ahmadrohman66@guru.sd.belajar.id',
  'ahmadfawzanrohman@gmail.com',
  'fasen.syl@gmail.com',
  'fazan.syl@gmail.com'
];

const ALLOWED_ADMIN_EMAILS = [
  'm.hodri36@admin.sd.belajar.id',
  'mohnaufan56@guru.sd.belajar.id'
];

const ALLOWED_GURU_EMAILS = [
  'mohammadilyas69@guru.sd.belajar.id',
  'tayidatulbiroh97@guru.sd.belajar.id',
  'muhandokokuncoro99@guru.sd.belajar.id',
  'nurmadjid24@guru.sd.belajar.id',
  'homsiatulfalah10@guru.sd.belajar.id',
  'mohammadkurdi711@guru.sd.belajar.id'
];

const DEFAULT_USER_NAMES: Record<string, string> = {
  'ahmadrohman66@guru.sd.belajar.id': 'Ahmad Fawzan Rohman',
  'ahmadfawzanrohman@gmail.com': 'Ahmad Fawzan Rohman',
  'fasen.syl@gmail.com': 'Fasen SYL',
  'fazan.syl@gmail.com': 'Fazan SYL',
  'm.hodri36@admin.sd.belajar.id': 'M. Hodri',
  'mohnaufan56@guru.sd.belajar.id': 'Moh. Naufan',
  'mohammadilyas69@guru.sd.belajar.id': 'Mohammad Ilyas, M.Pd.',
  'tayidatulbiroh97@guru.sd.belajar.id': 'Tayidatul Biroh',
  'muhandokokuncoro99@guru.sd.belajar.id': 'Muhandoko Kuncoro',
  'nurmadjid24@guru.sd.belajar.id': 'Nur Madjid',
  'homsiatulfalah10@guru.sd.belajar.id': 'Homsiatul Falah',
  'mohammadkurdi711@guru.sd.belajar.id': 'Mohammad Kurdi'
};

// Authenticate user with Email and Password against 'll1login' collection
export async function authenticateWithEmailPassword(email: string, password: string): Promise<AppUser> {
  const emailLower = email.trim().toLowerCase();
  const docId = emailLower;
  const now = new Date().toISOString();

  try {
    const docRef = doc(db, 'll1login', docId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      const storedPassword = data.password;

      // If document already has a password set, verify match
      if (storedPassword && storedPassword !== '' && storedPassword !== password) {
        throw new Error('PASSWORD_INCORRECT');
      }

      // If document did not have password, set it to the entered password
      const effectivePassword = storedPassword || password;
      
      try {
        await setDoc(docRef, {
          password: effectivePassword,
          lastLogin: now
        }, { merge: true });
      } catch (e) {
        console.warn('Failed to update lastLogin on Firestore:', e);
      }

      const role: AppUserRole = (data.role as AppUserRole) || 
        (SUPERADMIN_EMAILS.includes(emailLower) ? 'Superadmin' : 
        (ALLOWED_ADMIN_EMAILS.includes(emailLower) ? 'Admin' : 'Guru'));

      const user: AppUser = {
        id: data.id || docId,
        email: data.email || emailLower,
        name: data.name || DEFAULT_USER_NAMES[emailLower] || 'Pengguna',
        role: role,
        createdAt: data.createdAt || (emailLower === 'ahmadrohman66@guru.sd.belajar.id' ? '2026-07-12T10:54:27.785Z' : now),
        lastLogin: now,
        password: effectivePassword,
        allowedMenus: data.allowedMenus || undefined
      };

      return user;
    } else {
      // Document does not exist in Firestore yet
      const isSuper = SUPERADMIN_EMAILS.includes(emailLower);
      const isAdmin = ALLOWED_ADMIN_EMAILS.includes(emailLower);
      const isGuru = ALLOWED_GURU_EMAILS.includes(emailLower);

      if (isSuper || isAdmin || isGuru || emailLower === 'ahmadrohman66@guru.sd.belajar.id') {
        const role: AppUserRole = isSuper ? 'Superadmin' : (isAdmin ? 'Admin' : 'Guru');
        const name = DEFAULT_USER_NAMES[emailLower] || 'Pengguna';
        const createdAt = emailLower === 'ahmadrohman66@guru.sd.belajar.id' ? '2026-07-12T10:54:27.785Z' : now;

        const newUser: AppUser = {
          id: docId,
          email: emailLower,
          name: name,
          role: role,
          createdAt: createdAt,
          lastLogin: now,
          password: password,
          allowedMenus: []
        };

        try {
          await setDoc(docRef, {
            id: docId,
            email: emailLower,
            name: name,
            role: role,
            createdAt: createdAt,
            lastLogin: now,
            password: password,
            allowedMenus: []
          });
        } catch (createErr) {
          console.warn('Could not create user document on Firestore:', createErr);
        }

        return newUser;
      }

      // Check local cache for users created offline
      const cachedUsers = localStorage.getItem('edumaster_users');
      if (cachedUsers) {
        const parsed: AppUser[] = JSON.parse(cachedUsers);
        const matched = parsed.find(u => u.email.toLowerCase() === emailLower);
        if (matched) {
          if (matched.password && matched.password !== password) {
            throw new Error('PASSWORD_INCORRECT');
          }
          return {
            ...matched,
            lastLogin: now,
            password: matched.password || password
          };
        }
      }

      throw new Error('USER_NOT_FOUND');
    }
  } catch (error: any) {
    if (error.message === 'PASSWORD_INCORRECT' || error.message === 'USER_NOT_FOUND') {
      throw error;
    }
    console.warn('Firestore offline / error fallback during email/password login:', error);

    // Fallback: check localStorage
    const cachedUsers = localStorage.getItem('edumaster_users');
    if (cachedUsers) {
      const parsed: AppUser[] = JSON.parse(cachedUsers);
      const matched = parsed.find(u => u.email.toLowerCase() === emailLower);
      if (matched) {
        if (matched.password && matched.password !== password) {
          throw new Error('PASSWORD_INCORRECT');
        }
        return {
          ...matched,
          lastLogin: now,
          password: matched.password || password
        };
      }
    }

    if (SUPERADMIN_EMAILS.includes(emailLower)) {
      return {
        id: emailLower,
        email: emailLower,
        name: DEFAULT_USER_NAMES[emailLower] || 'Ahmad Fawzan Rohman',
        role: 'Superadmin',
        createdAt: emailLower === 'ahmadrohman66@guru.sd.belajar.id' ? '2026-07-12T10:54:27.785Z' : now,
        lastLogin: now,
        password: password
      };
    }

    throw error;
  }
}

// Sync or register logged in user inside 'll1login' collection
export async function syncUserOnLogin(email: string, displayName: string): Promise<AppUser> {
  const docId = email.trim().toLowerCase();
  const path = `ll1login/${docId}`;
  const emailLower = email.toLowerCase().trim();
  const now = new Date().toISOString();
  
  try {
    const docRef = doc(db, 'll1login', docId);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      const data = docSnap.data();
      const userRole: AppUserRole = (data.role as AppUserRole) || (SUPERADMIN_EMAILS.includes(emailLower) ? 'Superadmin' : (ALLOWED_ADMIN_EMAILS.includes(emailLower) ? 'Admin' : 'Guru'));
      
      try {
        await setDoc(docRef, { 
          id: docId,
          email: data.email || email,
          name: data.name || displayName,
          role: userRole,
          lastLogin: now 
        }, { merge: true });
      } catch (writeErr) {
        console.warn('Could not update lastLogin on Firestore:', writeErr);
      }

      return {
        id: docId,
        email: data.email || email,
        name: data.name || displayName,
        role: userRole,
        createdAt: data.createdAt || now,
        lastLogin: now,
        password: data.password,
        allowedMenus: data.allowedMenus || undefined
      };
    } else {
      if (SUPERADMIN_EMAILS.includes(emailLower) || ALLOWED_ADMIN_EMAILS.includes(emailLower) || ALLOWED_GURU_EMAILS.includes(emailLower)) {
        let role: AppUserRole = 'Guru';
        if (SUPERADMIN_EMAILS.includes(emailLower)) {
          role = 'Superadmin';
        } else if (ALLOWED_ADMIN_EMAILS.includes(emailLower)) {
          role = 'Admin';
        }
        const newUser: AppUser = {
          id: docId,
          email: email,
          name: displayName || DEFAULT_USER_NAMES[emailLower] || 'Pengguna',
          role: role,
          createdAt: emailLower === 'ahmadrohman66@guru.sd.belajar.id' ? '2026-07-12T10:54:27.785Z' : now,
          lastLogin: now
        };
        
        try {
          await setDoc(docRef, {
            id: docId,
            email: email,
            name: newUser.name,
            role: role,
            createdAt: newUser.createdAt,
            lastLogin: now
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
    console.warn('syncUserOnLogin fallback:', error);
    let fallbackRole: AppUserRole = 'Guru';
    if (SUPERADMIN_EMAILS.includes(emailLower)) {
      fallbackRole = 'Superadmin';
    } else if (ALLOWED_ADMIN_EMAILS.includes(emailLower)) {
      fallbackRole = 'Admin';
    }
    return {
      id: docId,
      email,
      name: displayName || DEFAULT_USER_NAMES[emailLower] || 'Pengguna',
      role: fallbackRole,
      createdAt: emailLower === 'ahmadrohman66@guru.sd.belajar.id' ? '2026-07-12T10:54:27.785Z' : now,
      lastLogin: now
    };
  }
}
