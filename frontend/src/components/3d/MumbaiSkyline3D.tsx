/// <reference types="@react-three/fiber" />
import { useRef, Suspense, useMemo } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Float, Stars, Environment, MeshDistortMaterial } from '@react-three/drei'
import * as THREE from 'three'
import type { WeatherCondition } from '@/types'

// ── Building data (Mumbai skyline silhouette — stylized) ──────────────────────
const BUILDINGS = [
  // height, x, z, width, depth
  [4.0, -12, -2, 0.8, 0.8],  // BKC tower
  [5.5, -10, -1, 0.7, 0.7],
  [3.2, -9,  -3, 1.0, 0.9],
  [6.0, -8,   0, 0.6, 0.6],  // Tall tower
  [2.5, -7,  -2, 1.2, 1.0],
  [4.8, -6,  -1, 0.7, 0.7],
  [3.0, -5,  -3, 1.1, 0.8],
  [5.0, -4,   0, 0.6, 0.6],
  [2.2, -3,  -2, 1.3, 1.0],
  [7.0, -2,  -0.5, 0.5, 0.5], // Landmark tower
  [3.5, -1,  -2, 1.0, 0.9],
  [4.5,  0,   0, 0.65, 0.65],
  [2.8,  1,  -3, 1.1, 0.8],
  [5.5,  2,  -1, 0.6, 0.6],
  [3.0,  3,  -2.5, 1.0, 0.9],
  [6.5,  4,   0, 0.55, 0.55],
  [2.5,  5,  -2, 1.2, 1.0],
  [4.0,  6,  -1, 0.7, 0.7],
  [3.5,  7,  -3, 1.0, 0.8],
  [5.0,  8,   0, 0.6, 0.6],
  [2.0,  9,  -2, 1.3, 1.0],
  [4.5, 10,  -1, 0.65, 0.65],
  [3.0, 11,  -2.5, 1.0, 0.9],
  [3.8, 12,  -1, 0.7, 0.7],
]

// ── Single building mesh ──────────────────────────────────────────────────────
function Building({
  height, x, z, width, depth, isNight
}: {
  height: number; x: number; z: number; width: number; depth: number; isNight: boolean
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const windowsRef = useRef<THREE.Mesh>(null)

  // Window emission — simulates office lights
  const windowColor = isNight ? '#35C6E8' : '#FFFFFF'
  const windowIntensity = isNight ? 0.8 : 0.1

  return (
    <group position={[x, height / 2 - 0.5, z]}>
      {/* Main building body */}
      <mesh ref={meshRef} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color={isNight ? '#0A1828' : '#8FB5D0'}
          roughness={0.6}
          metalness={0.3}
          envMapIntensity={isNight ? 0.5 : 1.0}
        />
      </mesh>

      {/* Window grid overlay */}
      <mesh position={[0, 0, depth / 2 + 0.01]}>
        <planeGeometry args={[width * 0.9, height * 0.9]} />
        <meshStandardMaterial
          color={windowColor}
          transparent
          opacity={windowIntensity * 0.15}
          emissive={windowColor}
          emissiveIntensity={windowIntensity * 0.3}
        />
      </mesh>

      {/* Rooftop glow — beacon */}
      {height > 4.5 && (
        <mesh position={[0, height / 2 + 0.1, 0]}>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshStandardMaterial
            color="#FF4466"
            emissive="#FF4466"
            emissiveIntensity={isNight ? 2 : 0.3}
          />
        </mesh>
      )}
    </group>
  )
}

// ── City ground plane ─────────────────────────────────────────────────────────
function GroundPlane({ isNight }: { isNight: boolean }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]} receiveShadow>
      <planeGeometry args={[60, 30]} />
      <meshStandardMaterial
        color={isNight ? '#040C18' : '#1A3A5C'}
        roughness={0.8}
        metalness={0.1}
      />
    </mesh>
  )
}

// ── Water reflection plane ────────────────────────────────────────────────────
function WaterPlane({ isNight }: { isNight: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (meshRef.current) {
      meshRef.current.position.y = -0.4 + Math.sin(clock.elapsedTime * 0.5) * 0.03
    }
  })
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 8]}>
      <planeGeometry args={[60, 10]} />
      <meshStandardMaterial
        color={isNight ? '#050F20' : '#1E4A7A'}
        roughness={0.1}
        metalness={0.8}
        transparent
        opacity={0.85}
        envMapIntensity={1.5}
      />
    </mesh>
  )
}

// ── Atmosphere / fog sphere ───────────────────────────────────────────────────
function AtmosphereHaze({ isNight, condition }: { isNight: boolean; condition: WeatherCondition }) {
  const color = isNight ? '#05080F' : '#A8C8E8'
  return (
    <mesh>
      <sphereGeometry args={[40, 32, 32]} />
      <meshBasicMaterial color={color} side={THREE.BackSide} transparent opacity={0.4} />
    </mesh>
  )
}

// ── Floating risk orbs ────────────────────────────────────────────────────────
function RiskOrb({ position, color, intensity }: {
  position: [number, number, number]; color: string; intensity: number
}) {
  return (
    <Float speed={2} rotationIntensity={0.2} floatIntensity={0.5}>
      <mesh position={position}>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={intensity}
          transparent
          opacity={0.9}
        />
      </mesh>
      <pointLight position={position} color={color} intensity={intensity * 0.5} distance={3} />
    </Float>
  )
}

// ── Main scene ────────────────────────────────────────────────────────────────
function Scene({ isNight, condition, floodLevel, heatLevel }: {
  isNight: boolean
  condition: WeatherCondition
  floodLevel?: string
  heatLevel?: string
}) {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null)

  useFrame(({ clock }) => {
    if (cameraRef.current) {
      // Very subtle camera bob
      cameraRef.current.position.y = 3 + Math.sin(clock.elapsedTime * 0.2) * 0.1
    }
  })

  const riskOrbColor = floodLevel === 'critical' ? '#FF5364'
    : floodLevel === 'high' ? '#FF8A00'
    : '#35C6E8'

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={isNight ? 0.1 : 0.4} color={isNight ? '#1A3050' : '#E8F4FF'} />
      <directionalLight
        position={isNight ? [10, 20, 5] : [20, 30, 10]}
        intensity={isNight ? 0.3 : 1.2}
        color={isNight ? '#3A5A80' : '#FFF5E0'}
        castShadow
      />
      {/* Cyan accent fill from camera side */}
      <pointLight position={[-10, 8, 10]} color="#35C6E8" intensity={isNight ? 0.5 : 0.1} distance={30} />
      {/* Warm fill from behind */}
      <pointLight position={[10, 5, -10]} color="#FFB547" intensity={isNight ? 0.2 : 0.1} distance={25} />

      {/* Stars (night only) */}
      {isNight && <Stars radius={80} depth={40} count={1200} factor={3} fade speed={0.5} />}

      {/* Environment */}
      <AtmosphereHaze isNight={isNight} condition={condition} />
      <GroundPlane isNight={isNight} />
      <WaterPlane isNight={isNight} />

      {/* Buildings */}
      {BUILDINGS.map(([h, x, z, w, d], i) => (
        <Building key={i} height={h} x={x} z={z} width={w} depth={d} isNight={isNight} />
      ))}

      {/* Risk orbs hovering above key localities */}
      <RiskOrb position={[-8, 5, -1]} color={riskOrbColor} intensity={1.5} />
      <RiskOrb position={[0, 6, 0]} color={heatLevel === 'high' || heatLevel === 'critical' ? '#FF8A00' : '#32D6A0'} intensity={1.2} />
      <RiskOrb position={[8, 4.5, -1]} color="#35C6E8" intensity={1.0} />

      {/* Moonlight / sunlight accent */}
      {isNight ? (
        <pointLight position={[15, 25, -5]} color="#B0D0F0" intensity={1.0} distance={80} />
      ) : (
        <spotLight position={[20, 40, 10]} angle={0.3} penumbra={0.8} intensity={2} color="#FFF8E0" castShadow />
      )}
    </>
  )
}

// ── Public component ──────────────────────────────────────────────────────────
interface MumbaiSkyline3DProps {
  isNight: boolean
  condition?: WeatherCondition
  floodLevel?: string
  heatLevel?: string
  className?: string
}

export function MumbaiSkyline3D({
  isNight,
  condition = 'clear',
  floodLevel,
  heatLevel,
  className,
}: MumbaiSkyline3DProps) {
  return (
    <div className={className} aria-hidden="true">
      <Canvas
        camera={{ position: [0, 3, 14], fov: 55 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        shadows="soft"
        dpr={[1, 1.5]}
      >
        <Suspense fallback={null}>
          <Scene
            isNight={isNight}
            condition={condition}
            floodLevel={floodLevel}
            heatLevel={heatLevel}
          />
        </Suspense>
      </Canvas>
    </div>
  )
}
