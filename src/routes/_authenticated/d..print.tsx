import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/d/print')({
  component: RouteComponent,
})

function RouteComponent() {
  return <div>Hello "/_authenticated/d/print"!</div>
}
