import { describe, expect, it } from 'vitest'
import { validateAttachments, MAX_FILE_BYTES } from './attachmentRules'

describe('private feedback attachment limits', () => {
  it('accepts multiple PNG, JPG and arbitrary file types', () => {
    expect(validateAttachments([{name:'screen.png',type:'image/png',size:1500},{name:'screen.jpg',type:'image/jpeg',size:3000},{name:'notes.zip',type:'application/zip',size:6000}])).toBe('')
  })
  it('rejects empty or individually oversized attachments', () => {
    expect(validateAttachments([{size:0}])).toMatch(/Empty/)
    expect(validateAttachments([{size:MAX_FILE_BYTES+1}])).toMatch(/10 MB/)
  })
  it('rejects more than ten or more than 50 MiB combined', () => {
    expect(validateAttachments(Array.from({length:11},()=>({size:1})))).toMatch(/10 attachments/)
    expect(validateAttachments(Array.from({length:6},()=>({size:MAX_FILE_BYTES})))).toMatch(/50 MB/)
  })
})
