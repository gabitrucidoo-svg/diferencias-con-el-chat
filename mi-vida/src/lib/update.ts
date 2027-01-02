import { getDB, patch, put, ui } from './store'
import { perfil } from './seed'
import type { Company } from './types'

/** Aplica una sola vez los cambios de empresas del perfil a quien ya usaba la app, sin tocar lo que haya editado. */
export function updateProfile() {
  const run = () => {
    const s = getDB().settings[0]; if (!['al día', 'local'].includes(ui.sync)) return false
    if (!s?.onboarded) return false
    if (!perfil.rev || (s.rev ?? 1) >= perfil.rev) return true
    for (const [i, c] of perfil.companies.entries()) {
      const old = getDB().companies.find(x => x.id === c.id)
      if (!old) put('companies', { status: 'activa', order: i, ...c } as Company)
      else if (perfil.renamed?.[c.id!] === old.name) put('companies', { ...old, name: c.name!, status: c.status!, vision: c.vision })
    }
    patch('settings', 'main', { rev: perfil.rev }); return true
  }
  const t = setInterval(() => { if (run()) clearInterval(t) }, 1500)
}
