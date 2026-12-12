/**
 * React Three Fiber global JSX intrinsic elements declaration.
 * This makes Three.js elements (mesh, group, boxGeometry, etc.)
 * available as JSX in .tsx files without explicit import.
 */
import type { ThreeElements } from '@react-three/fiber'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}
