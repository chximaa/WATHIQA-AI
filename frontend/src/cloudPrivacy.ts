export const cloudBlockKey = 'wathiqa-cloud-blocked'
let sessionBlocked = false

export function isCloudBlocked() {
  try {
    const value = localStorage.getItem(cloudBlockKey)
    return sessionBlocked || (value != null && value !== 'false')
  } catch {
    return true
  }
}

export function changeCloudBlock(blocked: boolean) {
  try {
    localStorage.setItem(cloudBlockKey, String(blocked))
    sessionBlocked = false
    return true
  } catch {
    sessionBlocked = true
    return false
  }
}
