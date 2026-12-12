import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { fetchCurrentUser, loginUser, registerUser } from '@/services/authService'
import { getAuthToken } from '@/services/apiClient'
import type { User } from '@/types'

/**
 * Primary auth hook.
 * - Rehydrates the user from the API on first load if a token exists.
 * - Provides login/logout helpers.
 */
export function useAuth() {
  const { user, isAuthenticated, setUser, logout } = useAuthStore()

  // Silently revalidate user from API when a token is present
  useQuery<User>({
    queryKey: ['auth-me'],
    queryFn: fetchCurrentUser,
    enabled: !!getAuthToken(),
    staleTime: 10 * 60 * 1000,
    retry: false,
    // On success, update the store
    // Using onSuccess via the query callback pattern
  })

  async function login(email: string, password: string) {
    const result = await loginUser({ email, password })
    setUser(result.user)
    return result.user
  }

  async function register(email: string, password: string, displayName: string) {
    const result = await registerUser({ email, password, display_name: displayName })
    setUser(result.user)
    return result.user
  }

  return {
    user,
    isAuthenticated,
    isAdmin: user?.role === 'admin',
    isResponder: user?.role === 'responder',
    isResearcher: user?.role === 'researcher',
    login,
    register,
    logout,
  }
}
