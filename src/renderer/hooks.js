import { useEffect, useState } from 'react'

const imageCache = new Map()

export function useImage(rel) {
  const [src, setSrc] = useState(() => (rel ? imageCache.get(rel) || '' : ''))
  useEffect(() => {
    if (!rel) { setSrc(''); return }
    if (imageCache.has(rel)) { setSrc(imageCache.get(rel)); return }
    let alive = true
    window.api.image.read(rel).then((data) => {
      imageCache.set(rel, data)
      if (alive) setSrc(data)
    }).catch(() => { if (alive) setSrc('') })
    return () => { alive = false }
  }, [rel])
  return src
}
