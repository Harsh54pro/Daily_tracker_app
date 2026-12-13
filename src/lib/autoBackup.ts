import {readLocal, writeLocal} from './db'

/**
 * Automatic backups into a folder the user picks (File System Access API).
 * Available in desktop Chrome and Edge only. Picking a Google Drive or OneDrive
 * folder gives an off-device copy. Browsers ask again for permission after a
 * restart; that needs a click, so status becomes 'needs-permission'.
 */
export type AutoBackupStatus = 'unsupported' | 'off' | 'on' | 'needs-permission'

interface PermissionHandle extends FileSystemDirectoryHandle {
  queryPermission?: (d: {mode: 'readwrite'}) => Promise<PermissionState>
  requestPermission?: (d: {mode: 'readwrite'}) => Promise<PermissionState>
}
declare global { interface Window { showDirectoryPicker?: (o?: {mode?: 'readwrite'; id?: string}) => Promise<FileSystemDirectoryHandle> } }

const KEY = 'backup-folder'
export const autoBackupSupported = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'

export async function folderStatus(): Promise<{status: AutoBackupStatus; name?: string}> {
  if (!autoBackupSupported()) return {status: 'unsupported'}
  const handle = await readLocal<PermissionHandle>(KEY).catch(() => undefined)
  if (!handle) return {status: 'off'}
  const permission = await handle.queryPermission?.({mode: 'readwrite'}) ?? 'granted'
  return {status: permission === 'granted' ? 'on' : 'needs-permission', name: handle.name}
}

export async function chooseFolder(): Promise<string> {
  const handle = await window.showDirectoryPicker!({mode: 'readwrite', id: 'observatory-backups'})
  await writeLocal(KEY, handle)
  return handle.name
}

export async function resumeFolder(): Promise<boolean> {
  const handle = await readLocal<PermissionHandle>(KEY)
  return (await handle?.requestPermission?.({mode: 'readwrite'})) === 'granted'
}

export const forgetFolder = () => writeLocal(KEY, null)

/** Overwrite one rolling backup file in the chosen folder. */
export async function writeToFolder(fileName: string, data: string): Promise<void> {
  const handle = await readLocal<PermissionHandle>(KEY)
  if (!handle) throw new Error('No backup folder chosen')
  const file = await handle.getFileHandle(fileName, {create: true})
  const stream = await file.createWritable()
  await stream.write(data)
  await stream.close()
}
