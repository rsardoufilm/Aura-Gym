import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'

const BASE = import.meta.env.BASE_URL || '/'
const BRANDING = BASE + 'branding/wakeupmuscle/'

/** Logo WakeUp Muscle que acompanha o tema atual e usa fallback local em caso de erro. */
export default function BrandLogo({ size = 48, variant = 'symbol', alt = 'WakeUp Muscle', className, style = {} }) {
  const theme = useStore(state => state.S?.theme === 'dark' ? 'dark' : 'light')
  const dark = theme === 'dark'
  const candidates = variant === 'wordmark'
    ? (dark
      ? ['01_logo_principal_fundo_escuro.svg', '01_logo_principal_fundo_escuro.png', '03_logo_sem_slogan.svg', '03_logo_sem_slogan.png', '05_icone_app.svg', '06_icone_app_512.png']
      : ['02_logo_principal_fundo_claro.svg', '02_logo_principal_fundo_claro.png', '05_icone_app.svg', '06_icone_app_512.png'])
    : variant === 'no-slogan'
      ? (dark ? ['03_logo_sem_slogan.svg', '03_logo_sem_slogan.png', '01_logo_principal_fundo_escuro.svg', '05_icone_app.svg'] : ['02_logo_principal_fundo_claro.svg', '02_logo_principal_fundo_claro.png', '05_icone_app.svg'])
      : variant === 'mark'
        ? ['04_simbolo_isolado.svg', '04_simbolo_isolado_2400.png', '05_icone_app.svg', '06_icone_app_512.png']
        : ['05_icone_app.svg', '06_icone_app_512.png', '05_icone_app_1024.png', '04_simbolo_isolado.svg']

  const [candidateIndex, setCandidateIndex] = useState(0)
  useEffect(() => setCandidateIndex(0), [theme, variant])
  if (candidateIndex >= candidates.length) return null

  const wordmark = variant === 'wordmark' || variant === 'no-slogan'
  const width = wordmark ? Math.round(size * 2.8) : size
  const height = wordmark ? Math.round(size * 0.88) : size

  return (
    <img
      key={theme + '-' + variant + '-' + candidateIndex}
      src={BRANDING + candidates[candidateIndex]}
      alt={alt}
      width={width}
      height={height}
      className={className}
      loading="eager"
      decoding="async"
      draggable="false"
      onError={() => setCandidateIndex(current => Math.min(current + 1, candidates.length))}
      style={{
        width,
        height,
        display: 'block',
        flexShrink: 0,
        objectFit: 'contain',
        borderRadius: wordmark ? 0 : 16,
        ...style,
      }}
    />
  )
}
