export const MAX_ATTACHMENTS = 10
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_TOTAL_BYTES = 50 * 1024 * 1024

export function validateAttachments(files) {
  if (files.length > MAX_ATTACHMENTS) return 'Choose up to 10 attachments.'
  if (files.some(file => !file.size)) return 'Empty files cannot be attached.'
  if (files.some(file => file.size > MAX_FILE_BYTES)) return 'Each attachment must be 10 MB or smaller.'
  if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_BYTES) return 'Combined attachments must be 50 MB or smaller.'
  return ''
}

export function formatAttachmentSize(size) {
  return size < 1024 * 1024 ? Math.max(1, Math.ceil(size / 1024)) + ' KB' : (size / (1024 * 1024)).toFixed(1) + ' MB'
}
