import { useId, useState } from 'react'
import { formatAttachmentSize, validateAttachments } from './attachmentRules'

export function AttachmentPicker({ files, onChange, disabled = false }) {
  const inputId = useId()
  const [error, setError] = useState('')
  function add(incoming) {
    const next = [...files, ...incoming]
    const problem = validateAttachments(next)
    setError(problem)
    if (!problem) onChange(next)
  }
  return <fieldset className="private-attachment-picker" disabled={disabled}>
    <legend>Attachments (optional)</legend>
    <label htmlFor={inputId}>Add screenshots or files</label>
    <input id={inputId} type="file" multiple onChange={event => { add(Array.from(event.target.files || [])); event.target.value = '' }} />
    <small>PNG, JPG, PDF and other file types. Up to 10 files, 10 MB each, 50 MB total. Remove customer or call details before uploading.</small>
    {error && <p role="alert">{error}</p>}
    {files.length > 0 && <ul className="private-attachment-list">{files.map((file, index) =>
      <li key={index}><span>{file.name} · {formatAttachmentSize(file.size)}</span>
      <button type="button" aria-label={'Remove ' + file.name} onClick={() => { setError(''); onChange(files.filter((_, i) => i !== index)) }}>Remove</button></li>
    )}</ul>}
  </fieldset>
}
