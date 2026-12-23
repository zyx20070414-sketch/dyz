import { useEffect, useRef, useState } from 'react'

export function useAutoScroll(deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null)
  const [stick, setStick] = useState(true)
  const [showJump, setShowJump] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || !stick) return
    el.scrollTop = el.scrollHeight
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => {
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight
      const nearBottom = dist < 80
      setStick(nearBottom)
      setShowJump(!nearBottom)
    }
    el.addEventListener('scroll', onScroll)
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const jumpToBottom = () => {
    const el = ref.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    setStick(true)
    setShowJump(false)
  }

  return { ref, showJump, jumpToBottom }
}
