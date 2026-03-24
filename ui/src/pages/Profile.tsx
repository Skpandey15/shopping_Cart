import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { authApi } from '../api/auth'
import { useAuthStore } from '../store/authStore'
import { User, Mail, Shield, Hash } from 'lucide-react'
import { PageSpinner } from '../components/ui/Spinner'

export default function Profile() {
  const { user: storedUser, setUser } = useAuthStore()

  const { data: user, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
    initialData: storedUser ?? undefined,
  })

  useEffect(() => { if (user) setUser(user) }, [user, setUser])

  if (isLoading && !storedUser) return <PageSpinner />

  const u = user ?? storedUser

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Profile</h2>
        <p className="text-sm text-gray-500 mt-0.5">Your account details</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="bg-gradient-to-r from-brand-600 to-blue-600 px-6 py-8 flex items-center gap-4">
          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center text-white text-2xl font-bold">
            {u?.fullName?.[0]?.toUpperCase() ?? 'U'}
          </div>
          <div>
            <h3 className="text-xl font-bold text-white">{u?.fullName}</h3>
            <p className="text-blue-100 text-sm">{u?.role ?? 'Customer'}</p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {[
            { icon: Hash,   label: 'User ID',  value: u?.id },
            { icon: Mail,   label: 'Email',    value: u?.email },
            { icon: User,   label: 'Full Name',value: u?.fullName },
            { icon: Shield, label: 'Role',     value: u?.role ?? 'CUSTOMER' },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-3">
              <div className="w-8 h-8 bg-brand-50 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                <Icon size={15} className="text-brand-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">{label}</p>
                <p className="text-sm font-medium text-gray-900 font-mono">{value ?? '—'}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
