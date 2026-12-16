import { useState } from 'react'

/**
 * Logo oficial WakeUp Muscle.
 *
 * Prioriza arquivos fornecidos pelo usuário em /branding/wakeupmuscle.
 * Mantém os caminhos históricos como fallback para builds ainda sem os novos
 * arquivos. A cadeia de fallback não depende de rede externa.
 */
const BASE = import.meta.env.BASE_URL || '/'
const BRANDING = `${BASE}branding/wakeupmuscle/`
const LEGACY = BASE

const LOGO_CANDIDATES = [
  `${BRANDING}logo-principal.png`,
  `${BRANDING}logo.png`,
  `${BRANDING}logo-principal.svg`,
  `${BRANDING}logo.svg`,
  `${BRANDING}logo-circular.png`,
  `${BRANDING}logo-quadrada.png`,
  `${LEGACY}aura_gym_logo_circular_512.png`,
  `${LEGACY}icon-512.png`,
]

export default function BrandLogo({ size = 48, alt = 'WakeUp Muscle', className, style = {} }) {
  const [candidateIndex, setCandidateIndex] = useState(0)

  const handleError = () => {
    setCandidateIndex(current => Math.min(current + 1, LOGO_CANDIDATES.length))
  }

  if (candidateIndex >= LOGO_CANDIDATES.length) return null

  return (
    <img
      src={LOGO_CANDIDATES[candidateIndex]}
      alt={alt}
      width={size}
      height={size}
      className={className}
      loading="eager"
      decoding="async"
      draggable="false"
      onError={handleError}
      style={{
        width: size,
        height: size,
        display: 'block',
        flexShrink: 0,
        objectFit: 'contain',
        borderRadius: '50%',
        ...style,
      }}
    />
  )
}
