import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, UserRole } from '@/types'
import { logoutUser, normalizeUser } from '@/services/authService'
import { getAuthToken } from '@/services/apiClient'

interface AuthState {
  user: User | null
  isAuthenticated: boolean

  // Actions
  setUser: (user: User) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: !!getAuthToken(),

      setUser: (user) => set({ user, isAuthenticated: true }),

      logout: () => {
        logoutUser()
        set({ user: null, isAuthenticated: false })
      },
    }),
    {
      name: 'climaguard-auth',
      // Only persist the user object — the token lives in localStorage separately
      partialize: (state) => ({ user: state.user }),
      // Re-derive auth state from the token on every load. A persisted user
      // without a token (logged out elsewhere / cleared storage) is discarded.
      merge: (persisted, current) => {
        const hasToken = !!getAuthToken()
        // normalizeUser also upgrades users persisted in the older snake_case shape.
        const user = hasToken ? normalizeUser((persisted as { user?: unknown } | null)?.user) : null
        return { ...current, user, isAuthenticated: hasToken }
      },
    }
  )
)

// Role helpers
export function hasRole(user: User | null, ...roles: UserRole[]): boolean {
  if (!user) return false
  return roles.includes(user.role)
}

export function isAdmin(user: User | null): boolean {
  return hasRole(user, 'admin')
}

export function isResponder(user: User | null): boolean {
  return hasRole(user, 'responder')
}
