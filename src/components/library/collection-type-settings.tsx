import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Pencil, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card'
import { libraryRequest } from './api'
import { MetadataSettings } from './metadata-settings'
export function CollectionTypeSettings({
  collectionTypeId,
}: {
  collectionTypeId?: string
}) {
  const [types, setTypes] = useState<{ id: string; name: string }[]>([]),
    [name, setName] = useState(''),
    [editing, setEditing] = useState<string | null>(null),
    [editName, setEditName] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    const c = new AbortController()
    libraryRequest('?view=metadata-settings', undefined, c.signal)
      .then((x) => setTypes(x.collectionTypes))
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message)
      })
    return () => c.abort()
  }, [])
  async function save(id?: string) {
    setBusy(true)
    setError('')
    try {
      await libraryRequest('', {
        action: 'collection-type-save',
        input: { ...(id ? { id } : {}), name: id ? editName : name },
      })
      setTypes(
        (await libraryRequest('?view=metadata-settings')).collectionTypes,
      )
      setName('')
      setEditing(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (collectionTypeId)
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/settings"
          search={{ section: 'collection-types' }}
          className="text-sm underline"
        >
          Back to collection types
        </Link>
        <MetadataSettings
          key={collectionTypeId}
          collectionTypeId={collectionTypeId}
        />
      </div>
    )
  return (
    <Card className="metadata-settings">
      <CardHeader>
        <CardTitle>Collection types</CardTitle>
        <CardDescription>Reusable types and their metadata.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="divide-y rounded-lg border">
          {types.map((type) => (
            <div
              key={type.id}
              className="flex min-h-12 items-center gap-2 px-3 py-2"
            >
              {editing === type.id ? (
                <form
                  className="flex min-w-0 flex-1 gap-1"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void save(type.id)
                  }}
                >
                  <Input
                    aria-label="Type name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={80}
                    required
                    disabled={busy}
                  />
                  <Button
                    type="submit"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Save ${type.name}`}
                    disabled={busy}
                  >
                    <Check className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Cancel rename"
                    disabled={busy}
                    onClick={() => setEditing(null)}
                  >
                    <X className="size-4" />
                  </Button>
                </form>
              ) : (
                <>
                  <Link
                    to="/settings"
                    search={{
                      section: 'collection-types',
                      collectionTypeId: type.id,
                    }}
                    className="min-w-0 flex-1 truncate text-sm underline"
                  >
                    {type.name}
                  </Link>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Rename ${type.name}`}
                    disabled={busy}
                    onClick={() => {
                      setEditing(type.id)
                      setEditName(type.name)
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                </>
              )}
            </div>
          ))}
          <form
            aria-label="Add collection type"
            className="flex gap-2 p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <Input
              aria-label="New collection type name"
              placeholder="Type name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={80}
              disabled={busy}
            />
            <Button type="submit" size="sm" disabled={busy}>
              Add
            </Button>
          </form>
        </div>
        <p className="metadata-help text-sm">
          Open a type to define its properties. Assign types in a collection’s
          General settings.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
