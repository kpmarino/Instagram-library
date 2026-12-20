import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Sun,
  Moon,
  Monitor,
  UserRound,
  Settings,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  defaultPreferences,
  type Preferences,
} from '@/domain/settings/preferences'
import { applyPreferences } from './theme'
import { libraryRequest } from './api'
export function AccountNavigation({ onSignOut }: { onSignOut: () => void }) {
  const [ready, setReady] = useState(false)
  const [p, setP] = useState(defaultPreferences),
    [name, setName] = useState('Owner'),
    [error, setError] = useState('')
  useEffect(() => {
    const refresh = () => {
      libraryRequest('?view=settings')
        .then((x) => {
          setP(x.preferences)
          setReady(true)
          setName(x.ownerName)
        })
        .catch(() => {})
    }
    refresh()
    window.addEventListener('library-settings-saved', refresh)
    return () => window.removeEventListener('library-settings-saved', refresh)
  }, [])
  useEffect(() => {
    if (!ready) return
    applyPreferences(p, true)
    const media = matchMedia('(prefers-color-scheme: dark)')
    const update = () => applyPreferences(p, true)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [p, ready])
  const Icon = p.mode === 'dark' ? Moon : p.mode === 'light' ? Sun : Monitor
  return (
    <nav
      aria-label="Account navigation"
      className="flex shrink-0 items-center gap-1"
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Theme: ${p.mode}. Change theme`}
        title={`Theme: ${p.mode}`}
        onClick={async () => {
          const next = {
            ...p,
            mode:
              p.mode === 'system'
                ? 'light'
                : p.mode === 'light'
                  ? 'dark'
                  : 'system',
          } as Preferences
          try {
            await libraryRequest('', {
              action: 'settings-save',
              input: { preferences: next },
            })
            setP(next)
          } catch {
            setError('Theme could not be saved.')
          }
        }}
      >
        <Icon />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" aria-label={`Account: ${name}`} />}
        >
          <UserRound data-icon="inline-start" />
          <span className="max-w-24 truncate">{name}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{name} · signed in</DropdownMenuLabel>
            <DropdownMenuItem
              render={
                <Link to="/settings" search={{ section: 'appearance' }} />
              }
            >
              <Settings />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<Link to="/settings" search={{ section: 'admin' }} />}
            >
              <ShieldCheck />
              Administration
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={onSignOut}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <span role="alert" className="text-xs">
          {error}
        </span>
      )}
    </nav>
  )
}
