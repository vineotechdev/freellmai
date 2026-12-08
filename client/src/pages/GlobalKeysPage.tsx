import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ShieldAlert, Plus, Trash2, Globe } from 'lucide-react'
import { apiFetch, getToken } from '@/lib/api'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { PLATFORMS } from '@/components/keys/shared'

interface GlobalKeyItem {
  id: number
  platform: string
  label: string
  maskedKey: string
  status: string
  enabled: boolean
}

export function isSuperAdminFromToken(): boolean {
  try {
    const token = getToken() || ''
    const parts = token.split('.')
    if (parts.length !== 3) return false
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    return Boolean(payload?.is_super_admin || payload?.role === 'super_admin')
  } catch {
    return false
  }
}

export default function GlobalKeysPage() {
  const queryClient = useQueryClient()
  const isSuperAdmin = isSuperAdminFromToken()

  const [platform, setPlatform] = useState('google')
  const [providerSearch, setProviderSearch] = useState('')
  const [keySearch, setKeySearch] = useState('')
  const [label, setLabel] = useState('')
  const [accountId, setAccountId] = useState('')
  const [apiKey, setApiKey] = useState('')

  const filteredPlatforms = PLATFORMS.filter(
    (p) =>
      p.label.toLowerCase().includes(providerSearch.toLowerCase()) ||
      p.value.toLowerCase().includes(providerSearch.toLowerCase()),
  )

  const { data: keys = [], isLoading } = useQuery<GlobalKeyItem[]>({
    queryKey: ['global-keys'],
    queryFn: () => apiFetch('/api/global-keys'),
    enabled: isSuperAdmin,
  })

  const filteredKeys = keys.filter(
    (k) =>
      k.label.toLowerCase().includes(keySearch.toLowerCase()) ||
      k.platform.toLowerCase().includes(keySearch.toLowerCase()),
  )

  const createKey = useMutation({
    mutationFn: () => {
      const finalKey =
        platform === 'cloudflare' && accountId.trim()
          ? `${accountId.trim()}:${apiKey.trim()}`
          : apiKey.trim()
      return apiFetch('/api/global-keys', {
        method: 'POST',
        body: JSON.stringify({ platform, label: label.trim() || undefined, key: finalKey }),
      })
    },
    onSuccess: () => {
      setLabel('')
      setAccountId('')
      setApiKey('')
      queryClient.invalidateQueries({ queryKey: ['global-keys'] })
    },
  })

  const toggleKey = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiFetch(`/api/global-keys/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['global-keys'] }),
  })

  const deleteKey = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/global-keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['global-keys'] }),
  })

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <ShieldAlert className="mx-auto mb-3 size-10 text-destructive" />
        <h1 className="text-lg font-semibold">SuperAdmin Access Required</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Global Keys are restricted to platform SuperAdmins.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Keys"
        description="Platform-wide fallback keys managed by SuperAdmin. Used automatically when a user's key and company key are absent or rate-limited."
      />

      <section className="rounded-3xl border bg-card p-5 space-y-4">
        <h2 className="text-sm font-medium flex items-center gap-2">
          <Plus className="size-4" /> Add Global Key
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            value={providerSearch}
            onChange={(e) => {
              const q = e.target.value
              setProviderSearch(q)
              const first = PLATFORMS.find(
                (p) =>
                  p.label.toLowerCase().includes(q.toLowerCase()) ||
                  p.value.toLowerCase().includes(q.toLowerCase()),
              )
              if (first) setPlatform(first.value)
            }}
            placeholder="Search provider (e.g. cloudflare, nvidia, google)..."
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="rounded-lg border bg-background px-3 py-2 text-sm"
          >
            {filteredPlatforms.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (optional)"
          />
          {platform === 'cloudflare' && (
            <Input
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="Cloudflare Account / Worker ID"
            />
          )}
          <Input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={platform === 'cloudflare' ? 'Cloudflare API Token' : 'API Key'}
          />
        </div>
        <Button
          size="sm"
          disabled={!apiKey.trim() || (platform === 'cloudflare' && !accountId.trim()) || createKey.isPending}
          onClick={() => createKey.mutate()}
        >
          {createKey.isPending ? 'Adding...' : 'Add Global Key'}
        </Button>
      </section>

      <section className="rounded-3xl border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium flex items-center gap-2">
            <Globe className="size-4" /> Configured Global Keys ({filteredKeys.length})
          </h2>
          <Input
            value={keySearch}
            onChange={(e) => setKeySearch(e.target.value)}
            placeholder="Filter keys by provider or label..."
            className="max-w-xs"
          />
        </div>
        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading...</p>
        ) : filteredKeys.length === 0 ? (
          <p className="text-xs text-muted-foreground">No global keys match.</p>
        ) : (
          <div className="divide-y">
            {filteredKeys.map((k) => (
              <div key={k.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-sm font-medium">
                    {k.label} <span className="text-xs text-muted-foreground">({k.platform})</span>
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">{k.maskedKey}</div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={k.enabled}
                    onCheckedChange={(enabled) => toggleKey.mutate({ id: k.id, enabled })}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteKey.mutate(k.id)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
