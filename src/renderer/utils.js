export const money = (value) => `${Number(value || 0).toFixed(2).replace('.', ',')} DH`

export function localDate(date = new Date()) {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return d.toISOString().slice(0, 10)
}

export function displayDate(value, lang = 'fr') {
  if (!value) return ''
  const [datePart, timePart = ''] = String(value).replace('T', ' ').split(' ')
  const [y, m, d] = datePart.split('-')
  const time = timePart.slice(0, 5)
  return lang === 'ar' ? `${d}/${m}/${y} ${time}` : `${d}/${m}/${y} ${time}`
}

export async function resizeImage(file, max = 900) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Format de fichier invalide')
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Lecture du fichier impossible'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Image illisible'))
    image.src = dataUrl
  })
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.82)
}
