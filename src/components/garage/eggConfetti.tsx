import type { CSSProperties, JSX } from 'react';
import { createPortal } from 'react-dom';
import damier from '../../assets/garage/confetti/egg-damier.svg';
import halloween from '../../assets/garage/confetti/egg-halloween.svg';
import noel from '../../assets/garage/confetti/egg-noel.svg';
import pois from '../../assets/garage/confetti/egg-pois.svg';
import rayures from '../../assets/garage/confetti/egg-rayures.svg';
import sunset from '../../assets/garage/confetti/egg-sunset.svg';
import zigzag from '../../assets/garage/confetti/egg-zigzag.svg';
const EGGS = [damier, pois, rayures, sunset, zigzag, halloween, noel];
const PARTICLES = Array.from({ length: 32 }, (_, index) => {
  return {
    src: EGGS[index % EGGS.length],
    style: {
      left: `${2 + ((index * 37) % 97)}%`,
      '--egg-drift': `${(index % 2 ? 1 : -1) * (15 + (index % 5) * 10)}px`,
      '--egg-spin': `${(index % 2 ? 1 : -1) * (35 + (index % 4) * 20)}deg`,
      animationDelay: `${index * 45}ms`,
      animationDuration: `${2400 + (index % 4) * 200}ms`,
      width: 20 + (index % 3) * 6,
    } as CSSProperties,
  };
});

/**
 * Rain pixel eggs across the viewport after a first discovery
 * @param props Completion handler for removing the rain
 * @returns A noninteractive viewport overlay
 */
export default function EggConfetti({ onComplete }: {
  onComplete: () => void;
}): JSX.Element {
  return createPortal(
    <div className="egg-confetti" aria-hidden="true">
      {PARTICLES.map((particle, index) => (
        <img
          key={index}
          src={particle.src}
          alt=""
          draggable={false}
          style={particle.style}
          onAnimationEnd={index === PARTICLES.length - 1 ? onComplete : undefined}
        />
      ))}
    </div>,
    document.body,
  );
}
