// Import de test : tsx scripts/import-cli.ts [dossier] [fichier de sortie]
import fs from 'node:fs'
import path from 'node:path'
import { importerDossier } from '../src/main/etl/import'
import type { Jeu } from '../src/shared/types'

async function main(): Promise<void> {
  const dossier = path.resolve(process.argv[2] ?? 'data')
  const sortie = path.resolve(process.argv[3] ?? path.join('out', 'import-test.json'))
  if (!fs.existsSync(dossier)) {
    console.error(`Dossier introuvable : ${dossier}`)
    process.exitCode = 1
    return
  }
  const { jeu, rapport } = await importerDossier(dossier)
  fs.mkdirSync(path.dirname(sortie), { recursive: true })
  fs.writeFileSync(sortie, JSON.stringify(jeu, null, 2), 'utf8')

  console.log(`Dossier : ${dossier}`)
  console.log(`Durée   : ${rapport.dureeMs} ms`)
  console.log(`Fichiers lus : ${rapport.fichiersLus}`)
  console.log(`Cadres : ${rapport.cadres} | événements : ${rapport.evenements} | congés : ${rapport.conges} | conflits : ${rapport.conflits}`)
  console.log(`Structures : ${jeu.structures.length} | sources : ${jeu.sources.length}`)
  if (rapport.fichiersEnErreur.length) {
    console.log('Fichiers en erreur :')
    for (const e of rapport.fichiersEnErreur) console.log(`  - ${e.fichier} : ${e.erreur}`)
  }
  console.log(`Jeu écrit dans ${sortie}`)
  const apercu = jeu.cadres.slice(0, 12).map((c: Jeu['cadres'][number]) => ({
    nom: c.nomComplet, poste: c.affectation?.poste, structure: c.affectation?.structureNom,
    sources: c.sources.length, conflits: c.nbConflits
  }))
  console.log('Aperçu :', JSON.stringify(apercu, null, 2))
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
