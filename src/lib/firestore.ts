import { db, auth } from './firebase';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where } from 'firebase/firestore';
import { AppUser, AppUserRole } from '../types';

export interface Kehadiran {
  id: string;
  npsn: string;
  nama: string;
  role: string;
  kelas?: string;
  status: 'Hadir' | 'Sakit' | 'Izin' | 'Alpa';
  tanggal: string; // YYYY-MM-DD
  keterangan?: string;
  createdAt: string;
}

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
    return result;
  } catch (error) {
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

// Helper to parse Firestore/ISO/numeric timestamp into standard date strings
function parseTimestamp(timestamp: any, defaultDateStr?: string): { tanggal: string, createdAt: string } {
  let dateForTanggal = new Date();
  let dateForCreatedAt = new Date();
  
  const parseStr = (str: string): Date | null => {
    if (!str) return null;
    const s = str.trim();
    // Check YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const parts = s.split('T')[0].split('-');
      return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    }
    // Check DD/MM/YYYY or DD-MM-YYYY
    const parts = s.split(/[\/\-\.]/);
    if (parts.length === 3) {
      const p0 = parseInt(parts[0]);
      const p1 = parseInt(parts[1]);
      const p2 = parseInt(parts[2]);
      if (!isNaN(p0) && !isNaN(p1) && !isNaN(p2)) {
        if (parts[0].length === 4) {
          return new Date(p0, p1 - 1, p2);
        } else if (parts[2].length === 4) {
          return new Date(p2, p1 - 1, p0);
        }
      }
    }
    const parsed = Date.parse(s);
    if (!isNaN(parsed)) {
      return new Date(parsed);
    }
    return null;
  };

  // Determine the attendance date (tanggal) - prefer the explicit defaultDateStr (data.tanggal)
  let tanggalStr = '';
  if (defaultDateStr) {
    const parsedDefault = parseStr(defaultDateStr);
    if (parsedDefault) {
      const yyyy = parsedDefault.getFullYear();
      const mm = String(parsedDefault.getMonth() + 1).padStart(2, '0');
      const dd = String(parsedDefault.getDate()).padStart(2, '0');
      tanggalStr = `${yyyy}-${mm}-${dd}`;
    }
  }

  // Parse timestamp for createdAt
  if (timestamp) {
    if (typeof timestamp.toDate === 'function') {
      dateForCreatedAt = timestamp.toDate();
    } else if (typeof timestamp === 'object' && timestamp.seconds) {
      dateForCreatedAt = new Date(timestamp.seconds * 1000);
    } else if (typeof timestamp === 'number') {
      if (timestamp < 10000000000) {
        dateForCreatedAt = new Date(timestamp * 1000);
      } else {
        dateForCreatedAt = new Date(timestamp);
      }
    } else if (typeof timestamp === 'string') {
      const d = parseStr(timestamp);
      if (d) dateForCreatedAt = d;
    }
  }

  // If we couldn't parse tanggal from defaultDateStr, fall back to the timestamp date
  if (!tanggalStr) {
    const yyyy = dateForCreatedAt.getFullYear();
    const mm = String(dateForCreatedAt.getMonth() + 1).padStart(2, '0');
    const dd = String(dateForCreatedAt.getDate()).padStart(2, '0');
    tanggalStr = `${yyyy}-${mm}-${dd}`;
  }

  return { tanggal: tanggalStr, createdAt: dateForCreatedAt.toISOString() };
}

// Fetch attendance records by NPSN
export async function fetchKehadiranByNpsn(npsn: string): Promise<Kehadiran[]> {
  const path = 'kehadiran';
  try {
    const colRef = collection(db, path);
    // Perform both queries to support both 'npsn' and 'school_id' field designs
    const q1 = query(colRef, where('npsn', '==', npsn));
    const q2 = query(colRef, where('school_id', '==', npsn));
    
    const [snapshot1, snapshot2] = await Promise.all([
      getDocs(q1).catch(() => null),
      getDocs(q2).catch(() => null)
    ]);
    
    const result: Kehadiran[] = [];
    const seenIds = new Set<string>();
    
    const processSnapshot = (snapshot: any) => {
      if (!snapshot) return;
      snapshot.forEach((docSnap: any) => {
        if (!seenIds.has(docSnap.id)) {
          seenIds.add(docSnap.id);
          const data = docSnap.data();
          
          // Parse date/time fields safely
          const timeData = parseTimestamp(data.timestamp || data.createdAt, data.tanggal);

          const rawRole = data.role || 'Siswa';
          const normalizedRole = rawRole.toLowerCase().trim() === 'guru' || rawRole.toLowerCase().trim() === 'pendidik' ? 'Guru' : 'Siswa';

          result.push({
            id: data.uid || data.id || docSnap.id,
            npsn: data.school_id || data.npsn || npsn,
            nama: data.name || data.nama || '',
            role: normalizedRole,
            kelas: data.kelas || '',
            status: (data.status as any) || 'Hadir',
            tanggal: timeData.tanggal,
            keterangan: data.keterangan || '',
            createdAt: timeData.createdAt,
            // Attach additional matching identifiers securely
            uid: data.uid || '',
            nisn: data.nisn || data.uid || '',
            studentNisn: data.studentNisn || data.nisn || ''
          } as any);
        }
      });
    };
    
    processSnapshot(snapshot1);
    processSnapshot(snapshot2);

    // Save to local cache
    try {
      localStorage.setItem(`edumaster_kehadiran_${npsn}`, JSON.stringify(result));
    } catch (e) {
      console.warn('Failed to cache attendance records', e);
    }
    return result;
  } catch (error) {
    console.warn('Failed to fetch from firestore, loading from cache:', error);
    // Try to load from cache if network fails
    try {
      const cached = localStorage.getItem(`edumaster_kehadiran_${npsn}`);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  }
}

// Add or update an attendance record
export async function saveKehadiran(record: Kehadiran): Promise<void> {
  const docId = record.id;
  const path = `kehadiran/${docId}`;
  try {
    const docRef = doc(db, 'kehadiran', docId);
    await setDoc(docRef, {
      id: docId,
      uid: docId, // Save uid field for perfect compatibility
      npsn: record.npsn,
      school_id: record.npsn, // Save school_id as well for perfect backward compatibility
      nama: record.nama,
      name: record.nama, // Save name field for perfect compatibility
      role: record.role,
      kelas: record.kelas || '',
      status: record.status,
      tanggal: record.tanggal,
      keterangan: record.keterangan || '',
      createdAt: record.createdAt,
      timestamp: record.createdAt // Save timestamp field for perfect compatibility
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Delete an attendance record
export async function deleteKehadiran(id: string): Promise<void> {
  const path = `kehadiran/${id}`;
  try {
    const docRef = doc(db, 'kehadiran', id);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
