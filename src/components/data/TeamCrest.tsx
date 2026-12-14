import { useEffect, useState } from 'react'
import { getStorageDownloadUrl } from '../../services/storageService'

const storageUrlCache = new Map<string, Promise<string>>()

interface TeamCrestProps {
  name: string
  path?: string | null | undefined
  size?: 'sm' | 'md'
}

export function TeamCrest({ name, path, size = 'sm' }: TeamCrestProps) {
  const [loadedAsset, setLoadedAsset] = useState<{
    path: string
    url: string
  } | null>(null)
  const url = path && loadedAsset?.path === path ? loadedAsset.url : null
  const dimension = size === 'md' ? 'size-8' : 'size-6'

  useEffect(() => {
    let active = true
    if (!path) return () => {
      active = false
    }

    let request = storageUrlCache.get(path)
    if (!request) {
      request = getStorageDownloadUrl(path)
      storageUrlCache.set(path, request)
    }
    void request
      .then((downloadUrl) => {
        if (active) setLoadedAsset({ path, url: downloadUrl })
      })
      .catch(() => {
        storageUrlCache.delete(path)
      })

    return () => {
      active = false
    }
  }, [path])

  return (
    <span
      aria-hidden="true"
      className={`grid ${dimension} shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-white/[0.04] text-[9px] font-bold text-muted`}
    >
      {url ? (
        <img
          alt=""
          className="size-full object-contain p-0.5"
          onError={() => {
            if (path) storageUrlCache.delete(path)
            setLoadedAsset(null)
          }}
          src={url}
        />
      ) : (
        name.trim().slice(0, 1).toLocaleUpperCase() || 'T'
      )}
    </span>
  )
}
