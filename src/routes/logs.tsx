import { useState, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useLogSearch } from '#/lib/logs/hooks'
import { requireAuth } from '#/lib/auth/guards'
import { LogSearch, LogFilters, LogTable, LogDetails } from '#/components/logs'
import type { LogSearchParams, LogEntry } from '#/types'
import type { SortingState } from '@tanstack/react-table'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import { Button } from '#/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { ChevronDown, ChevronRight, Filter } from 'lucide-react'

export const Route = createFileRoute('/logs')({
  beforeLoad: requireAuth,
  component: LogsPage,
})

function LogsPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [filters, setFilters] = useState<LogSearchParams>({})
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(50)
  const [sorting, setSorting] = useState<SortingState>([])
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(true)

  const searchParams: LogSearchParams = {
    ...filters,
    from: page * pageSize,
    size: pageSize,
    ...(searchQuery.trim() ? { raw_message: searchQuery.trim() } : {}),
  }

  const { data, isLoading, isError, error } = useLogSearch(searchParams)

  const handleFilterChange = useCallback((newFilters: LogSearchParams) => {
    setFilters(newFilters)
    setPage(0)
    setSelectedLog(null)
  }, [])

  const handlePageChange = useCallback((newPage: number) => {
    setPage(newPage)
    setSelectedLog(null)
  }, [])

  const handleSelectLog = useCallback((log: LogEntry | null) => {
    setSelectedLog(log)
    setDetailsOpen(log !== null)
  }, [])

  const handleCloseDetails = useCallback(() => {
    setDetailsOpen(false)
    setSelectedLog(null)
  }, [])

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query)
    setPage(0)
    setSelectedLog(null)
  }, [])

  const handlePivotIp = useCallback((ip: string) => {
    setFilters({ source_ip: ip })
    setSearchQuery('')
    setPage(0)
    setSelectedLog(null)
    setDetailsOpen(false)
  }, [])

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize))

  return (
    <div className="flex h-screen flex-col gap-0 overflow-hidden p-4 lg:p-6">
      {/* Page header */}
      <div className="flex items-center justify-between shrink-0 mb-4">
        <div>
          <h1 className="text-lg font-semibold text-(--sea-ink)">
            Log Explorer
          </h1>
          <p className="text-xs text-(--sea-ink-soft)">
            Search and investigate security events
          </p>
        </div>
        {data && (
          <span className="text-xs text-(--sea-ink-soft)">
            {data.total.toLocaleString()} total results
          </span>
        )}
      </div>

      {/* Search bar */}
      <div className="shrink-0 mb-4">
        <LogSearch value={searchQuery} onSearch={handleSearch} />
      </div>

      {/* Filters toggle + pagination toolbar */}
      <div className="flex items-center justify-between shrink-0 mb-3">
        <button
          type="button"
          onClick={() => setFiltersOpen(!filtersOpen)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-(--sea-ink-soft) hover:text-(--sea-ink) transition-colors"
        >
          <Filter className="size-3.5" />
          {filtersOpen ? (
            <ChevronDown className="size-3.5" />
          ) : (
            <ChevronRight className="size-3.5" />
          )}
          Filters
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs text-(--sea-ink-soft)">Rows per page:</span>
          <div className="w-20">
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v))
                setPage(0)
              }}
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
                <SelectItem value="200">200</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-xs"
              disabled={page <= 0}
              onClick={() => handlePageChange(page - 1)}
            >
              <ChevronRight className="size-3.5 rotate-180" />
            </Button>
            <span className="min-w-[5rem] text-center text-xs text-(--sea-ink-soft)">
              Page {page + 1} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon-xs"
              disabled={page >= totalPages - 1}
              onClick={() => handlePageChange(page + 1)}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Filters (collapsible) */}
      {filtersOpen && (
        <div className="shrink-0 mb-3">
          <LogFilters
            key={JSON.stringify(filters)}
            onFilterChange={handleFilterChange}
            initialValues={filters}
          />
        </div>
      )}

      {/* Table (fills remaining space) */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <LogTable
          logs={data?.hits ?? []}
          total={data?.total ?? 0}
          page={page}
          pageSize={pageSize}
          isLoading={isLoading}
          isError={isError}
          error={error}
          selectedLogId={selectedLog?.id}
          sorting={sorting}
          onSortingChange={setSorting}
          onPageChange={handlePageChange}
          onSelectLog={handleSelectLog}
          onPivotIp={handlePivotIp}
        />
      </div>

      {/* Details sheet */}
      <Sheet open={detailsOpen} onOpenChange={handleCloseDetails}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl overflow-y-auto p-6"
        >
          <SheetHeader>
            <SheetTitle className="sr-only">Log Details</SheetTitle>
          </SheetHeader>
          <LogDetails
            log={selectedLog}
            onClose={handleCloseDetails}
            onPivotIp={handlePivotIp}
          />
        </SheetContent>
      </Sheet>
    </div>
  )
}
