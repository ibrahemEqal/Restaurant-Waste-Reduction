import type { ReactNode } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { EmptyState, ErrorState } from './States'

type QueryLike = { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }

/** A titled card that shows a query's loading, error and empty states before its content. */
export function ChartCard({
  title,
  description,
  action,
  query,
  isEmpty = false,
  skeletonClassName = 'h-56',
  className,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  query: QueryLike
  isEmpty?: boolean
  skeletonClassName?: string
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>{title}</CardTitle>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="flex-1">
        {query.isPending ? (
          <Skeleton className={cn('w-full', skeletonClassName)} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : isEmpty ? (
          <EmptyState />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}
