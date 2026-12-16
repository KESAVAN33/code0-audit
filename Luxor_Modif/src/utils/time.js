// All times shown to users use 12-hour AM/PM format, even though the stored
// values are 24-hour "HH:MM" strings (e.g. check-in "14:00" → "2:00 PM").

export function formatTime12h(value) {
  if (!value) return null
  const raw = String(value).trim()
  if (!raw) return null

  // Already 12-hour ("2:00 PM", "11:00 am") — normalize spacing/case.
  const m12 = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])$/)
  if (m12) {
    return `${parseInt(m12[1], 10)}:${m12[2]} ${m12[3].toUpperCase()}`
  }

  const m24 = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?/)
  if (!m24) return raw
  const hour = parseInt(m24[1], 10)
  const minute = m24[2]
  if (hour === 0) return `12:${minute} AM`
  if (hour < 12) return `${hour}:${minute} AM`
  if (hour === 12) return `12:${minute} PM`
  return `${hour - 12}:${minute} PM`
}
