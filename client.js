/**
 * Temporary workaround for DSH 0.3.0-rc.4: the built-in sidebar keeps its
 * unpinned panel ids in memory only. This module mirrors that same store to
 * localStorage and restores it after a reload.
 *
 * It reaches the sidebar's injected `hooks.entryPins` and `setPinned` through
 * the current sidebar slot entry. That is an internal shape, not a public
 * service, so remove or re-check this module when upgrading DSH.
 */
window.__ModuleLoader__.load({
  id: 'dsh-sidebar-pins-persist',
  factory() {
    const STORAGE_KEY = 'dsh.sidebar-pins-persist:unpinned.v1'
    const FIXED_PANEL_ID = 'plugins'

    function cleanIds(ids) {
      if (!Array.isArray(ids)) return []
      return [...new Set(ids.filter(id =>
        typeof id === 'string' && id.length > 0 && id !== FIXED_PANEL_ID,
      ))]
    }

    function readSaved() {
      try {
        return cleanIds(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]'))
      } catch {
        return []
      }
    }

    function writeSaved(ids) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanIds(ids)))
      } catch {
        // localStorage may be unavailable; pinning then remains in-memory only.
      }
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        let attached = null
        let stopStore = null

        function detach() {
          if (stopStore !== null) {
            try {
              stopStore()
            } catch {}
            stopStore = null
          }
          attached = null
        }

        function attach() {
          const entry = ctx.slots.entriesOfSlot('sidebar')[0]
          if (!entry) {
            detach()
            return
          }
          if (entry === attached) return

          let injected
          try {
            injected = typeof entry.inject === 'function' ? entry.inject() : undefined
          } catch (error) {
            console.warn('[sidebar-pins-persist] could not read the sidebar injection', error)
            return
          }

          const pins = injected?.hooks?.entryPins
          const setPinned = injected?.setPinned
          if (
            !pins
            || typeof pins.getSnapshot !== 'function'
            || typeof pins.subscribe !== 'function'
            || typeof setPinned !== 'function'
          ) {
            return
          }

          detach()
          attached = entry

          for (const id of readSaved()) {
            try {
              setPinned(id, false)
            } catch {}
          }

          stopStore = pins.subscribe(() => {
            const current = pins.getSnapshot()
            writeSaved(Array.isArray(current) ? current : [])
          })
        }

        ctx.effect(() => {
          attach()
          const stopSubscription = ctx.slots.subscribe('sidebar', attach)
          return () => {
            try {
              stopSubscription()
            } catch {}
            detach()
          }
        }, 'sidebar-pins-persist: mirror panel pins')
      },
    }
  },
})
