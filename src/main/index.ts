// Processus principal : persistance JSON, handlers IPC et fenêtre principale.
import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import ExcelJS from 'exceljs'
import type { Affectation, Jeu, CadresubApi, ModificationCadre, RapportImport } from '@shared/types'
import { importerDossier, listerFichiersSource } from './etl/import'

// Classeur illisible et ancienne copie des 11 wilayas (remplacée par la version "(1)").
const SOURCES_EXCLUES_DEFAUT = [
  'Liste Nominative des Directeurs d_Agences et d_Etablissements CNAS.xlsx',
  'ETAT DES ONZES WILAYAS CREES.xlsx'
]

const CANAL = {
  chargerJeu: 'cadresub:chargerJeu',
  choisirDossier: 'cadresub:choisirDossier',
  importer: 'cadresub:importer',
  dossierParDefaut: 'cadresub:dossierParDefaut',
  exporterExcel: 'cadresub:exporterExcel',
  modifierCadre: 'cadresub:modifierCadre',
  supprimerCadre: 'cadresub:supprimerCadre',
  restaurerBase: 'cadresub:restaurerBase',
  resoudreConflit: 'cadresub:resoudreConflit',
  definirAgeRetraite: 'cadresub:definirAgeRetraite',
  sauvegarder: 'cadresub:sauvegarder',
  sources: 'cadresub:sources',
  definirSources: 'cadresub:definirSources'
} as const

function jeuVide(): Jeu {
  return {
    cadres: [], structures: [], evenements: [], conges: [], conflits: [], sources: [],
    meta: { importeLe: null, dossier: null, ageRetraite: 60 }
  }
}

function fichierJeu(): string {
  return path.join(app.getPath('userData'), 'cadresub.json')
}

let jeu: Jeu = jeuVide()

function chargerDepuisDisque(): Jeu {
  try {
    const chemin = fichierJeu()
    if (!fs.existsSync(chemin)) return jeuVide()
    const brut = JSON.parse(fs.readFileSync(chemin, 'utf8')) as Partial<Jeu>
    const base = jeuVide()
    return {
      cadres: Array.isArray(brut.cadres) ? brut.cadres : base.cadres,
      structures: Array.isArray(brut.structures) ? brut.structures : base.structures,
      evenements: Array.isArray(brut.evenements) ? brut.evenements : base.evenements,
      conges: Array.isArray(brut.conges) ? brut.conges : base.conges,
      conflits: Array.isArray(brut.conflits) ? brut.conflits : base.conflits,
      sources: Array.isArray(brut.sources) ? brut.sources : base.sources,
      meta: { ...base.meta, ...(brut.meta ?? {}) }
    }
  } catch {
    return jeuVide()
  }
}

function sauvegarderJeu(): string {
  const chemin = fichierJeu()
  fs.mkdirSync(path.dirname(chemin), { recursive: true })
  fs.writeFileSync(chemin, JSON.stringify(jeu, null, 2), 'utf8')
  return chemin
}

function fichierParametres(): string {
  return path.join(app.getPath('userData'), 'cadresub-parametres.json')
}

function chargerSourcesExclues(): string[] {
  try {
    const chemin = fichierParametres()
    if (!fs.existsSync(chemin)) return [...SOURCES_EXCLUES_DEFAUT]
    const brut = JSON.parse(fs.readFileSync(chemin, 'utf8')) as { sourcesExclues?: unknown }
    return Array.isArray(brut.sourcesExclues)
      ? [...new Set([...SOURCES_EXCLUES_DEFAUT, ...brut.sourcesExclues.filter((n): n is string => typeof n === 'string')])]
      : [...SOURCES_EXCLUES_DEFAUT]
  } catch {
    return [...SOURCES_EXCLUES_DEFAUT]
  }
}

let sourcesExclues = chargerSourcesExclues()

function sauvegarderSourcesExclues(): void {
  const chemin = fichierParametres()
  fs.mkdirSync(path.dirname(chemin), { recursive: true })
  fs.writeFileSync(chemin, JSON.stringify({ sourcesExclues }, null, 2), 'utf8')
}

function etatSources(): { dossier: string | null; fichiers: { nom: string; inclus: boolean }[] } {
  const dossier = dossierParDefaut()
  const fichiers = dossier
    ? listerFichiersSource(dossier).map((nom) => ({ nom, inclus: !sourcesExclues.includes(nom) }))
    : []
  return { dossier, fichiers }
}

function dossierParDefaut(): string | null {
  // En production, les classeurs sont embarqués dans resources/data (hors asar).
  const candidats = app.isPackaged
    ? [path.join(process.resourcesPath, 'data')]
    : [path.join(app.getAppPath(), 'data'), path.join(process.cwd(), 'data')]
  return candidats.find((d) => fs.existsSync(d)) ?? null
}

function enregistrerHandlers(): void {
  ipcMain.handle(CANAL.chargerJeu, () => jeu)
  ipcMain.handle(CANAL.sauvegarder, () => sauvegarderJeu())
  ipcMain.handle(CANAL.dossierParDefaut, () => dossierParDefaut())
  ipcMain.handle(CANAL.choisirDossier, async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Dossier des fichiers Excel' })
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0]
  })
  ipcMain.handle(CANAL.importer, async (_e, dossier: string): Promise<RapportImport> => {
    const resultat = await importerDossier(dossier, sourcesExclues)
    jeu = resultat.jeu
    sauvegarderJeu()
    return resultat.rapport
  })
  ipcMain.handle(CANAL.modifierCadre, (_e, m: ModificationCadre): Jeu => {
    const c = jeu.cadres.find((x) => x.id === m.id)
    if (c) {
      const { affectation, ...reste } = m.champs
      Object.assign(c, reste)
      if (affectation) {
        const base: Affectation = c.affectation ?? {
          structureId: null, structureNom: null, poste: null, posteCode: null, domaine: null,
          typePoste: 'AUTRE', dateOccupation: null, reference: null, interimaire: false,
          source: 'Modification manuelle'
        }
        c.affectation = { ...base, ...affectation }
      }
      c.modifieManuellement = true
      sauvegarderJeu()
    }
    return jeu
  })
  ipcMain.handle(CANAL.supprimerCadre, (_e, id: number): Jeu => {
    jeu.cadres = jeu.cadres.filter((c) => c.id !== id)
    jeu.evenements = jeu.evenements.filter((e) => e.cadreId !== id)
    jeu.conges = jeu.conges.filter((c) => c.cadreId !== id)
    jeu.conflits = jeu.conflits.filter((c) => c.cadreId !== id)
    sauvegarderJeu()
    return jeu
  })
  ipcMain.handle(CANAL.restaurerBase, async (): Promise<RapportImport> => {
    const dossier = dossierParDefaut()
    if (!dossier) throw new Error('Dossier de données intégré introuvable.')
    const resultat = await importerDossier(dossier, sourcesExclues)
    jeu = resultat.jeu
    sauvegarderJeu()
    return resultat.rapport
  })
  ipcMain.handle(CANAL.sources, () => etatSources())
  ipcMain.handle(CANAL.definirSources, (_e, exclues: string[]) => {
    sourcesExclues = Array.isArray(exclues)
      ? exclues.filter((n): n is string => typeof n === 'string')
      : []
    sauvegarderSourcesExclues()
    return etatSources()
  })
  ipcMain.handle(CANAL.resoudreConflit, (_e, id: number, valeur: string): Jeu => {
    const conflit = jeu.conflits.find((x) => x.id === id)
    if (conflit) {
      conflit.resolu = true
      conflit.retenue = valeur
      const c = jeu.cadres.find((x) => x.id === conflit.cadreId)
      if (c) {
        if (conflit.champ === 'structureNom' && c.affectation) c.affectation.structureNom = valeur
        else if (conflit.champ === 'poste' && c.affectation) c.affectation.poste = valeur
        else if (conflit.champ in c) (c as unknown as Record<string, unknown>)[conflit.champ] = valeur
        c.modifieManuellement = true
      }
      sauvegarderJeu()
    }
    return jeu
  })
  ipcMain.handle(CANAL.definirAgeRetraite, (_e, age: number): Jeu => {
    if (Number.isFinite(age) && age > 40 && age < 80) {
      jeu.meta.ageRetraite = age
      sauvegarderJeu()
    }
    return jeu
  })
  ipcMain.handle(
    CANAL.exporterExcel,
    async (
      _e,
      nomFichier: string,
      titre: string,
      colonnes: { titre: string; cle: string; largeur?: number }[],
      lignes: Record<string, unknown>[]
    ): Promise<string | null> => {
      const r = await dialog.showSaveDialog({
        title: 'Exporter en Excel',
        defaultPath: nomFichier,
        filters: [{ name: 'Excel', extensions: ['xlsx'] }]
      })
      if (r.canceled || !r.filePath) return null
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet(titre.slice(0, 31) || 'Export')
      ws.addRow(colonnes.map((c) => c.titre))
      const entete = ws.getRow(1)
      entete.font = { bold: true }
      entete.height = 24
      colonnes.forEach((c, i) => {
        ws.getColumn(i + 1).width = c.largeur ?? 20
      })
      for (const ligne of lignes) ws.addRow(colonnes.map((c) => ligne[c.cle] ?? ''))
      ws.views = [{ state: 'frozen', ySplit: 1 }]
      await wb.xlsx.writeFile(r.filePath)
      return r.filePath
    }
  )
}

function createWindow(): void {
  // ICO hors de l'asar : Windows peut sinon conserver l'icône Electron par défaut.
  const icone = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(__dirname, '../../build/icon.ico')
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: 'cadresub — Gestion des cadres dirigeants CNAS',
    icon: icone,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.setMenuBarVisibility(false)
  win.setIcon(icone)
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
}

app.setAppUserModelId('dz.cnas.cadresub')

app.whenReady().then(async () => {
  // Aucune barre de menu native (Fichier / Édition / Affichage…).
  Menu.setApplicationMenu(null)
  jeu = chargerDepuisDisque()
  // Premier lancement : on charge automatiquement les classeurs embarqués.
  if (!jeu.cadres.length) {
    const dossier = dossierParDefaut()
    if (dossier) {
      try {
        jeu = (await importerDossier(dossier, sourcesExclues)).jeu
        sauvegarderJeu()
      } catch (e) {
        console.error('Import initial impossible :', e)
      }
    }
  }
  enregistrerHandlers()
  createWindow()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

export type { CadresubApi }
