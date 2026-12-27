import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { DHAKMAR_PHOTO, PHOTO_LICENSES } from '@/lib/utils/hero-photo'
import styles from './district-panorama.module.css'

const panels = ['left', 'center', 'right'] as const

export function DistrictPanorama() {
  const { src, name, district, credit } = DHAKMAR_PHOTO

  return (
    <figure className={`site-shell ${styles.figure}`}>
      <div className={styles.panorama} role="img" aria-label="Sunlight across the fields below Dhakmar’s cliffs">
        {panels.map((panel) => (
          <span key={panel} className={styles.panel} data-panel={panel} aria-hidden="true">
            <span className={styles.crop}>
              <Image
                src={src}
                alt=""
                fill
                quality={90}
                sizes="(min-width: 88rem) 80rem, 91vw"
                className={styles.photo}
              />
            </span>
          </span>
        ))}
      </div>
      <figcaption className={styles.caption}>
        <span className={styles.location}><MapPin size={15} aria-hidden="true" />{name}, {district}</span>
        <span className={styles.credit}>
          <a href={credit.source}>© {credit.author}</a>
          {' · '}
          <a href={PHOTO_LICENSES[credit.license]}>{credit.license}</a>
          {' · Cropped'}
        </span>
      </figcaption>
    </figure>
  )
}
