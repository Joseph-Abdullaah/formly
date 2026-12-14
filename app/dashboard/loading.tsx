import { LoadingGrid } from "@/components/formly/dashboard/dashboard-view"

export default function DashboardLoading() {
  return (
    <div className="min-h-svh bg-background">
      <div className="h-header border-b" />
      <div className="mx-auto max-w-dashboard px-4 pt-8 sm:px-6">
        <LoadingGrid />
      </div>
    </div>
  )
}
