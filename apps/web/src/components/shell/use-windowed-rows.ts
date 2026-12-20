import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"

export function visibleRange(
  count: number,
  top: number,
  height: number,
  stride: number
) {
  const start = Math.max(0, Math.min(count, Math.floor(top / stride) - 8))
  const end = Math.max(
    start,
    Math.min(count, Math.ceil((top + height) / stride) + 8)
  )
  return { start, end }
}

// The sidebar's scroll container also holds shortcuts above and below the tree.
export function useWindowedRows(count: number, sidebar = false) {
  const ref = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({
    start: 0,
    end: 60,
    stride: sidebar ? 30 : 48,
  })
  const [pinned, setPinned] = useState<number | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const enabled = count > 80
  useLayoutEffect(() => {
    const list = ref.current
    const host = list?.closest<HTMLElement>(
      "[data-row-scroll],[data-slot=sidebar-content]"
    )
    if (!list || !host || !enabled) return
    function measure() {
      if (!list || !host) return
      const stride = sidebar
        ? parseFloat(getComputedStyle(host).getPropertyValue("--nav-row")) + 2
        : 48
      const top =
        host.getBoundingClientRect().top - list.getBoundingClientRect().top
      const { start, end } = visibleRange(count, top, host.clientHeight, stride)
      setView((v) =>
        v.start === start && v.end === end && v.stride === stride
          ? v
          : { start, end, stride }
      )
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(host)
    resize.observe(list)
    if (list.parentElement) resize.observe(list.parentElement)
    host.addEventListener("scroll", measure)
    return () => {
      resize.disconnect()
      host.removeEventListener("scroll", measure)
    }
  }, [count, enabled, sidebar])
  useLayoutEffect(() => {
    if (drag === null) return
    const host = ref.current?.closest<HTMLElement>(
      "[data-slot=sidebar-content]"
    )
    let velocity = 0
    function move(e: PointerEvent) {
      if (!host) return
      const rect = host.getBoundingClientRect()
      velocity =
        e.clientY < rect.top + 28 ? -12 : e.clientY > rect.bottom - 28 ? 12 : 0
    }
    function end() {
      setDrag(null)
    }
    const timer = window.setInterval(() => {
      if (velocity && host) host.scrollTop += velocity
    }, 24)
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
    return () => {
      clearInterval(timer)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
    }
  }, [drag])
  useLayoutEffect(() => {
    if (focus === null) return
    const target = ref.current?.querySelector<HTMLElement>(
      '[data-index="' + focus + '"]'
    )
    target?.scrollIntoView({ block: "nearest" })
    target?.focus({ preventScroll: true })
    setFocus(null)
  }, [focus])
  function index(target: EventTarget) {
    const attr =
      target instanceof Element
        ? target.closest<HTMLElement>("[data-index]")?.dataset.index
        : undefined
    return attr === undefined ? null : Number(attr)
  }
  function onKeyDownCapture(e: KeyboardEvent<HTMLDivElement>) {
    if (
      !enabled ||
      !(e.target instanceof HTMLElement) ||
      !e.target.hasAttribute("data-index") ||
      e.target.hasAttribute("data-moving")
    )
      return
    const i = index(e.target)
    if (i === null) return
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? count - 1
          : e.key === "ArrowUp"
            ? i - 1
            : e.key === "ArrowDown"
              ? i + 1
              : null
    if (next === null || next < 0 || next >= count) return
    if (
      sidebar &&
      next >= view.start &&
      next < view.end &&
      Math.abs(next - i) === 1
    )
      return
    e.preventDefault()
    e.stopPropagation()
    setFocus(next)
  }
  const indices: number[] = []
  const start = enabled ? Math.min(count, view.start) : 0,
    end = enabled ? Math.min(count, view.end) : count
  for (let i = start; i < end; i++) indices.push(i)
  if (enabled)
    for (const i of [pinned, drag, focus])
      if (i !== null && i < count && !indices.includes(i)) indices.push(i)
  indices.sort((a, b) => a - b)
  const gaps = indices.map(
    (i, k) => (i - (indices[k - 1] ?? -1) - 1) * view.stride
  )
  const bottom = (count - (indices.at(-1) ?? -1) - 1) * view.stride
  return {
    indices,
    gaps,
    bottom,
    props: {
      ref,
      onKeyDownCapture,
      onFocusCapture: (e: { target: EventTarget }) =>
        setPinned(index(e.target)),
      onPointerDownCapture: (e: { target: EventTarget }) => {
        if (enabled && sidebar) setDrag(index(e.target))
      },
    },
  }
}
