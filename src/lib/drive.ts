import { Siswa, Guru, SuratMasuk, SuratKeluar } from '../types';

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  webViewLink: string;
  thumbnailLink?: string;
  size?: string;
}

export interface DriveQuota {
  limit: string;
  usage: string;
  usageInDrive: string;
}

/**
 * Searches for or creates a folder with the specified name in Google Drive.
 */
export async function getOrCreateFolder(accessToken: string, folderName: string): Promise<string> {
  const cachedId = localStorage.getItem(`edumaster_drive_folder_${folderName}`);
  if (cachedId) {
    // Verify folder still exists by fetching it
    try {
      const checkUrl = `https://www.googleapis.com/drive/v3/files/${cachedId}?fields=id,trashed`;
      const res = await fetch(checkUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const checkData = await res.json();
        if (!checkData.trashed) {
          return cachedId;
        }
      }
    } catch (e) {
      console.warn('Failed to verify cached folder ID, searching afresh...', e);
    }
  }

  // Search for folder
  const query = encodeURIComponent(`name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;
  const response = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error('Gagal melakukan pencarian folder di Google Drive');
  }

  const data = await response.json();
  if (data.files && data.files.length > 0) {
    const folderId = data.files[0].id;
    localStorage.setItem(`edumaster_drive_folder_${folderName}`, folderId);
    return folderId;
  }

  // Create folder
  const createUrl = 'https://www.googleapis.com/drive/v3/files?fields=id';
  const createResponse = await fetch(createUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createResponse.ok) {
    const errText = await createResponse.text();
    throw new Error(`Gagal membuat folder baru di Google Drive: ${errText}`);
  }

  const createdFolder = await createResponse.json();
  localStorage.setItem(`edumaster_drive_folder_${folderName}`, createdFolder.id);
  return createdFolder.id;
}

/**
 * Uploads a file to Google Drive using multipart upload.
 * It also sets file sharing permission to "anyone with link can view".
 */
export async function uploadFileToDrive(
  accessToken: string,
  file: File,
  folderName = 'EduMaster_Arsip_Digital'
): Promise<{ id: string; name: string; webViewLink: string }> {
  // Get parent folder
  const folderId = await getOrCreateFolder(accessToken, folderName);

  // Prepare Multipart data using boundary
  const boundary = 'edumaster_drive_upload_boundary';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadata = {
    name: file.name,
    parents: [folderId],
  };

  // Read file as ArrayBuffer
  const reader = new FileReader();
  const fileBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });

  // Convert ArrayBuffer to Base64 safely
  const bytes = new Uint8Array(fileBuffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64Data = btoa(binary);

  const metadataPart = delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    '\r\n';

  const mediaPart = 'Content-Type: ' + (file.type || 'application/octet-stream') + '\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    base64Data +
    closeDelimiter;

  const multipartBody = metadataPart + mediaPart;

  const uploadUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';
  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!response.ok) {
    const errorMsg = await response.text();
    throw new Error(`Gagal mengunggah file ke Google Drive: ${errorMsg}`);
  }

  const result = await response.json();

  // Try updating permission to anyone with link can view
  try {
    await fetch(`https://www.googleapis.com/drive/v3/files/${result.id}/permissions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    });
  } catch (err) {
    console.warn('Gagal mengatur akses file Google Drive agar publik:', err);
  }

  return {
    id: result.id,
    name: result.name,
    webViewLink: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view?usp=drivesdk`,
  };
}

/**
 * Lists files uploaded to the app's folder in Google Drive.
 */
export async function listDriveFiles(
  accessToken: string,
  folderName = 'EduMaster_Arsip_Digital'
): Promise<DriveFile[]> {
  const folderId = await getOrCreateFolder(accessToken, folderName);
  const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType,createdTime,webViewLink,thumbnailLink,size)&orderBy=createdTime+desc`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gagal memuat daftar file Drive: ${errText}`);
  }

  const data = await response.json();
  return data.files || [];
}

/**
 * Deletes a file in Google Drive.
 */
export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gagal menghapus file dari Google Drive: ${errText}`);
  }
}

/**
 * Gets user's Google Drive storage quota info.
 */
export async function getDriveQuota(accessToken: string): Promise<DriveQuota> {
  const url = 'https://www.googleapis.com/drive/v3/about?fields=storageQuota';
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error('Gagal memuat data kuota Google Drive');
  }

  const data = await response.json();
  return {
    limit: data.storageQuota.limit || '0',
    usage: data.storageQuota.usage || '0',
    usageInDrive: data.storageQuota.usageInDrive || '0',
  };
}

/**
 * Creates a JSON backup of master data directly inside the Google Drive folder.
 */
export async function createDriveBackup(
  accessToken: string,
  data: {
    siswa: Siswa[];
    guru: Guru[];
    suratMasuk: SuratMasuk[];
    suratKeluar: SuratKeluar[];
  },
  folderName = 'EduMaster_Arsip_Digital'
): Promise<string> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFilename = `EduMaster_Backup_${timestamp}.json`;
  
  const folderId = await getOrCreateFolder(accessToken, folderName);

  const boundary = 'edumaster_drive_backup_boundary';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadata = {
    name: backupFilename,
    parents: [folderId],
    mimeType: 'application/json',
  };

  const backupString = JSON.stringify({
    info: {
      appName: 'X-Degan EDU (EduMaster)',
      backupTime: new Date().toISOString(),
      studentCount: data.siswa.length,
      teacherCount: data.guru.length,
      incomingCount: data.suratMasuk.length,
      outgoingCount: data.suratKeluar.length,
    },
    data,
  }, null, 2);

  const base64Data = btoa(unescape(encodeURIComponent(backupString)));

  const metadataPart = delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    '\r\n';

  const mediaPart = 'Content-Type: application/json\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    base64Data +
    closeDelimiter;

  const multipartBody = metadataPart + mediaPart;

  const uploadUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';
  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!response.ok) {
    const errorMsg = await response.text();
    throw new Error(`Gagal membuat file cadangan di Google Drive: ${errorMsg}`);
  }

  const result = await response.json();
  return result.name;
}
