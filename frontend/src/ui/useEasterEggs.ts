import { useEffect } from 'react'
import { STATIONS, useAppStore } from '../store/useAppStore'

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']

/** Global keyboard handling: Escape, station cycling, and two hidden interactions. */
export function useKeyboardAndEggs() {
  useEffect(() => {
    let konami = 0
    let typed = ''

    // A note for curious developers who open the console.
    console.info(
      '%cSHIVAM RAJ%c\nHello, fellow engineer. Try the Konami code, or type "select *" anywhere.',
      'font: 600 16px serif; color: #e9a650',
      'color: #b4aea3',
    )

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      const s = useAppStore.getState()

      if (e.key === 'Escape') {
        if (s.shiraOpen) s.setShiraOpen(false)
        else if (s.station) s.closeStation()
        return
      }
      if (typing) return

      // Konami code → maintenance window
      konami = e.key === KONAMI[konami] || e.key.toLowerCase() === KONAMI[konami] ? konami + 1 : e.key === KONAMI[0] ? 1 : 0
      if (konami === KONAMI.length) {
        konami = 0
        s.toggleMaintenance()
        s.pushToast(
          s.maintenance
            ? { title: 'Maintenance window closed', body: 'All services back online.' }
            : {
                title: 'Maintenance window opened',
                body: 'DBCC CHECKDB found 0 allocation errors and 0 consistency errors. Enter the code again to close it.',
              },
        )
        return
      }

      // Typing "select *" → a tiny result set
      if (e.key.length === 1) {
        typed = (typed + e.key.toLowerCase()).slice(-12)
        if (typed.endsWith('select *')) {
          typed = ''
          s.pushToast({
            title: 'SELECT * FROM curiosity;',
            body: '(1 row affected) — Please name your columns in production, though.',
          })
          return
        }
      }

      // [ and ] cycle through stations in the 3D world
      if (s.mode === 'world' && !s.shiraOpen && (e.key === ']' || e.key === '[')) {
        const i = s.station ? STATIONS.findIndex((x) => x.id === s.station) : -1
        const n = e.key === ']' ? (i + 1) % STATIONS.length : (i - 1 + STATIONS.length) % STATIONS.length
        s.openStation(STATIONS[n].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
