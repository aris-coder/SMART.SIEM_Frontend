import { useState } from 'react'
import { Flag } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Textarea } from '#/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '#/components/ui/dialog'
import { useFlagEvent } from '#/lib/logs/hooks'
import type { LogEntry } from '#/types'

interface FlagDialogProps {
  log: LogEntry
  open: boolean
  onOpenChange: (open: boolean) => void
  onFlagged?: () => void
}

export function FlagDialog({ log, open, onOpenChange, onFlagged }: FlagDialogProps) {
  const [reason, setReason] = useState('')
  const flagMutation = useFlagEvent()

  const handleSubmit = async () => {
    const event_snapshot = {
      id: log.id,
      event_id: log.source.event_id,
      collected_at: log.source.collected_at,
      source_type: log.source.source_type,
      hostname: log.source.hostname,
      source_ip: log.source.source_ip,
      user_principal: log.source.user_principal,
      event_taxonomy: log.source.event_taxonomy,
      action: log.source.action,
      outcome: log.source.outcome,
      severity: log.source.severity,
      raw_message: log.source.raw_message?.slice(0, 500),
    }

    try {
      await flagMutation.mutateAsync({
        ingestion_hash: log.source.ingestion_hash,
        reason: reason.trim() || undefined,
        event_snapshot,
      })
      setReason('')
      onOpenChange(false)
      onFlagged?.()
    } catch {
      // error handled by react-query
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flag className="size-4" />
            Flag Event
          </DialogTitle>
          <DialogDescription>
            Flag this event for further investigation.
            <br />
            <span className="font-mono text-[10px] text-muted-foreground">
              {log.source.ingestion_hash.slice(0, 20)}&hellip;
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="font-medium text-muted-foreground">Event ID</span>
              <p className="font-mono">{log.source.event_id}</p>
            </div>
            <div>
              <span className="font-medium text-muted-foreground">Source</span>
              <p className="truncate">{log.source.source_type}</p>
            </div>
            <div>
              <span className="font-medium text-muted-foreground">IP</span>
              <p className="font-mono">{log.source.source_ip}</p>
            </div>
            <div>
              <span className="font-medium text-muted-foreground">User</span>
              <p className="truncate">{log.source.user_principal || 'N/A'}</p>
            </div>
          </div>

          <div>
            <label htmlFor="flag-reason" className="text-xs font-medium text-muted-foreground">
              Reason <span className="text-muted-foreground/50">(optional)</span>
            </label>
            <Textarea
              id="flag-reason"
              placeholder="Why is this event being flagged?"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 resize-none"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={flagMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={flagMutation.isPending}
          >
            {flagMutation.isPending ? 'Flagging...' : 'Flag Event'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
