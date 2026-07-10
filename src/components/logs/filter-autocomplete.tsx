import { useState, useRef, useEffect, type KeyboardEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Input } from '#/components/ui/input'
import { cn } from '#/lib/utils'
import { useUniqueValues } from '#/lib/logs/hooks'

interface FilterAutocompleteProps {
  /** The field name sent to the API (e.g. "hostname", "source_type") */
  field: string
  /** Current filter value */
  value: string
  /** Called whenever the user types or selects a suggestion */
  onChange: (value: string) => void
  /** Placeholder text for the input */
  placeholder?: string
  /** Label shown above the input */
  label: string
}

/**
 * Combobox-style input that fetches unique values from
 * GET /api/v1/logs/unique-values?field=<field>&q=<search>
 *
 * Suggestions appear after the user types 3+ characters.
 * The input is **free-text** — suggestions are helpers, not constraints.
 * Results are cached via TanStack Query (5 min stale, 10 min gc).
 */
export function FilterAutocomplete({
  field,
  value,
  onChange,
  placeholder,
  label,
}: FilterAutocompleteProps) {
  const [inputValue, setInputValue] = useState(value)
  const [debouncedQ, setDebouncedQ] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)

  // Fetch suggestions. Pass undefined when < 3 chars so the hook
  // still fires (field is set) but the API doesn't filter by q.
  const { data: suggestions = [], isLoading, isError } = useUniqueValues(
    field,
    debouncedQ.length >= 3 ? debouncedQ : undefined,
  )

  // ── Sync external value changes (e.g. reset button) ──────────
  useEffect(() => {
    setInputValue(value)
  }, [value])

  // ── Debounce the search input (400 ms) ───────────────────────
  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setDebouncedQ(inputValue), 400)
    return () => clearTimeout(debounceRef.current)
  }, [inputValue])

  // ── Click-outside → close dropdown ───────────────────────────
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const minChars = 3
  const hasMinChars = debouncedQ.length >= minChars

  const showDropdown =
    isOpen && // user is interacting
    hasMinChars && // enough chars to search
    (isLoading || isError || suggestions.length > 0)

  // Also show a "no results" indicator when search returned empty
  const showEmpty =
    isOpen && !isLoading && !isError && hasMinChars && suggestions.length === 0

  // ── Helpers ──────────────────────────────────────────────────
  const select = (s: string) => {
    setInputValue(s)
    onChange(s)
    setIsOpen(false)
    setHighlightedIndex(-1)
    inputRef.current?.focus()
  }

  // ── Event handlers ───────────────────────────────────────────
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value
    setInputValue(v)
    onChange(v)
    setIsOpen(true)
    setHighlightedIndex(-1)
  }

  const handleFocus = () => {
    setIsOpen(true)
  }

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!showDropdown) {
      // Opening the dropdown with arrow keys when closed
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setIsOpen(true)
      }
      return
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setHighlightedIndex((i) =>
          i < suggestions.length - 1 ? i + 1 : 0,
        )
        break
      case 'ArrowUp':
        e.preventDefault()
        setHighlightedIndex((i) =>
          i > 0 ? i - 1 : suggestions.length - 1,
        )
        break
      case 'Enter':
        if (highlightedIndex >= 0) {
          e.preventDefault()
          select(suggestions[highlightedIndex])
        }
        break
      case 'Escape':
        setIsOpen(false)
        setHighlightedIndex(-1)
        break
    }
  }

  return (
    <div ref={containerRef} className="relative space-y-1">
      <label className="text-xs font-medium text-(--sea-ink-soft)">
        {label}
      </label>
      <Input
        ref={inputRef}
        placeholder={placeholder}
        value={inputValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        autoComplete="off"
        role="combobox"
        aria-expanded={showDropdown}
        aria-haspopup="listbox"
        aria-autocomplete="list"
      />

      {showDropdown && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-background shadow-lg">
          {isLoading ? (
            <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Loading suggestions…
            </div>
          ) : isError ? (
            <div className="px-3 py-2 text-sm text-muted-foreground">
              No suggestions available
            </div>
          ) : (
            <ul
              className="max-h-48 overflow-auto py-1"
              role="listbox"
              aria-label={`Suggestions for ${label}`}
            >
              {suggestions.map((suggestion, i) => (
                <li
                  key={suggestion}
                  role="option"
                  aria-selected={i === highlightedIndex}
                  className={cn(
                    'cursor-pointer px-3 py-1.5 text-sm transition-colors',
                    i === highlightedIndex
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-accent/50',
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault() // prevent blur before selection
                    select(suggestion)
                  }}
                  onMouseEnter={() => setHighlightedIndex(i)}
                >
                  {suggestion}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showEmpty && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm text-muted-foreground shadow-lg">
          No matching values found
        </div>
      )}
    </div>
  )
}
