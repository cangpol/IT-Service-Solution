import { createContext, useContext, ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, User } from '../api/client'

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isStaff: boolean
  isRequester: boolean
  isAdmin: boolean
  isSuperadmin: boolean
  refresh: () => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const { data: user, isLoading } = useQuery<User | null>({
    queryKey: ['auth-me'],
    queryFn: async () => {
      try {
        return await apiFetch<User>('/api/auth/me')
      } catch {
        return null
      }
    },
    retry: false,
  })

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['auth-me'] })
  }

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } finally {
      // Buang semua data akun sebelumnya dari memori, termasuk bila server tak terjangkau.
      qc.clear()
      qc.setQueryData(['auth-me'], null)
    }
  }

  const role = user?.role
  const isStaff = role === 'superadmin' || role === 'admin' || role === 'technician'
  const isAdmin = role === 'superadmin' || role === 'admin'
  const isSuperadmin = role === 'superadmin'
  const isRequester = role === 'dosen' || role === 'tendik'

  return (
    <AuthContext.Provider value={{ user: user ?? null, isLoading, isStaff, isRequester, isAdmin, isSuperadmin, refresh, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
