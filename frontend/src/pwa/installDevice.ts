export type InstallDevice = 'ios' | 'android' | 'desktop'

export function getInstallDevice(): InstallDevice {
  const { userAgent, maxTouchPoints } = navigator
  // Un iPad récent se présente comme un Mac, mais il est tactile
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return 'ios'
  }
  return /Android/.test(userAgent) ? 'android' : 'desktop'
}
