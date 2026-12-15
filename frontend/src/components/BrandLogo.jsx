/**
 * Logo oficial do WakeUp Muscle.
 *
 * O caminho relativo a BASE_URL funciona na raiz, em subdiretórios e nos builds
 * mobile. Se a imagem oficial falhar, tenta o ícone já incluído no app. Se os
 * dois arquivos não estiverem disponíveis, oculta a imagem sem derrubar a tela.
 */
const LOGO_SRC = `${import.meta.env.BASE_URL}aura_gym_logo_circular_512.png`
const FALLBACK_SRC = `${import.meta.env.BASE_URL}icon-512.png`

export default function BrandLogo({ size = 48, alt = 'WakeUp Muscle', className, style = {} }) {
  const handleError = event => {
    const image = event.currentTarget
    if (image.dataset.fallbackApplied !== 'true') {
      image.dataset.fallbackApplied = 'true'
      image.src = FALLBACK_SRC
      return
    }
    image.hidden = true
  }

  return (
    <img
      src={LOGO_SRC}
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
