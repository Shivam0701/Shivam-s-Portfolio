import { Html } from '@react-three/drei'
import type { ReactNode } from 'react'
import type * as THREE from 'three'

/**
 * A DOM label pinned to a 3D position. It stays mounted and fades in and out
 * (unmounting drei's <Html> mid-render upsets React 19, and fading looks better anyway).
 */
export function Label({
  position,
  visible,
  children,
  className = '',
}: {
  position: [number, number, number] | THREE.Vector3
  visible: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <Html position={position} center zIndexRange={[5, 0]} className={`w-label ${visible ? 'is-visible' : ''} ${className}`}>
      <div aria-hidden={!visible}>{children}</div>
    </Html>
  )
}
