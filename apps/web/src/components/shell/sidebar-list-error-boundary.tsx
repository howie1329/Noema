import { Component, type ErrorInfo, type ReactNode } from "react"

import { SidebarListStatus, type SidebarListKind } from "@/components/shell/sidebar-list-status"

type SidebarListErrorBoundaryProps = {
  children: ReactNode
  kind: SidebarListKind
  onRetry: () => void
  resetKey: number
}

type SidebarListErrorBoundaryState = {
  hasError: boolean
}

export class SidebarListErrorBoundary extends Component<
  SidebarListErrorBoundaryProps,
  SidebarListErrorBoundaryState
> {
  state: SidebarListErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): SidebarListErrorBoundaryState {
    return { hasError: true }
  }

  componentDidUpdate(prevProps: SidebarListErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[SidebarListErrorBoundary]", error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <SidebarListStatus
          state="error"
          kind={this.props.kind}
          onRetry={this.props.onRetry}
        />
      )
    }

    return this.props.children
  }
}