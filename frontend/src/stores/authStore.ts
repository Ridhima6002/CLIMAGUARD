import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, UserRole } from '@/types'
import { logoutUser } from '@/services/authService'
import { clearAuthToken, getAuthToken } from '@/services/apiClient'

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
      onRehydrateStorage: () => (state) => {
        // After rehydration, check if a token still exists
        if (state) {
          state.isAuthenticated = !!getAuthToken()
          if (!getAuthToken()) {
            state.user = null
          }
        }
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
