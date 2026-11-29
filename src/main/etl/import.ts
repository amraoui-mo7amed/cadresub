// Pipeline d'import : lecture des classeurs, fusion des identités, construction
// du jeu (cadres / affectations / événements / congés / conflits / sources).
import fs from 'node:fs'
import path from 'node:path'
import type {
  Affectation,
  Cadre,
  Conflit,
  Conge,
  Evenement,
  Jeu,
  RapportImport,
  SourceFichier,
  Structure,
  Valeur
} from '@shared/types'
import { lireClasseur, lireTable, texteCellule, valeur, valeurs, type LigneFeuille, type TableFeuille } from './lecture'
import { regleFeuille, LIBELLES_NATURE, type Nature } from './regles'
import {
  cleArabe,
  cleLettres,
  cleNom,
  normaliserCatSec,
  normaliserPoste,
  resoudreStructure,
  separerNom,
  similarite,
  versIsoDate,
  versNombre
} from './referentiel'

const CHAMPS_SUIVIS = [
  'nom', 'prenom', 'nomAr', 'sexe', 'dateNaissance', 'dateRecrutement', 'dateRetraite',
  'diplome', 'catSec', 'telephone', 'dateConfirmation', 'sanctions', 'postePrecedent',
  'structureNom', 'poste', 'observations'
] as const

type ChampSuivi = (typeof CHAMPS_SUIVIS)[number]

interface Fait {
  champ: ChampSuivi
  valeur: string
  source: string
  rang: number
}

interface CandidatAffectation {
  structureNom: string | null
  posteBrut: string | null
  domaine: string | null
  posteCode: string | null
  typePoste: Affectation['typePoste']
  dateOccupation: string | null
  reference: string | null
  interimaire: boolean
  source: string
  rang: number
}

interface CadreInterne {
  id: number
  cle: string
  faits: Fait[]
  affectations: CandidatAffectation[]
  sources: string[]
  rangs: Map<string, number>
  note: string | null
  boite: string | null
}

interface Contexte {
  cadres: CadreInterne[]
  parCle: Map<string, CadreInterne>
  evenements: Evenement[]
  conges: Conge[]
  sources: SourceFichier[]
  structures: Map<string, Structure>
  erreurs: { fichier: string; erreur: string }[]
  fichiersLus: number
}

function nouveauContexte(): Contexte {
  return {
    cadres: [], parCle: new Map(), evenements: [], conges: [], sources: [],
    structures: new Map(), erreurs: [], fichiersLus: 0
  }
}

function sourceLabel(fichier: string, feuille: string): string {
  return `${fichier} :: ${feuille}`
}

function ajouterFait(c: CadreInterne, champ: ChampSuivi, v: string | null | undefined, source: string, rang: number): void {
  const val = (v ?? '').replace(/\s+/g, ' ').trim()
  if (!val || val === '/') return
  c.faits.push({ champ, valeur: val, source, rang })
}

function meilleureValeur(c: CadreInterne, champ: ChampSuivi): Fait | null {
  const faits = c.faits.filter((f) => f.champ === champ)
  if (!faits.length) return null
  return faits.reduce((a, b) => (b.rang > a.rang ? b : a))
}

function valeurSimple(c: CadreInterne, champ: ChampSuivi): string | null {
  return meilleureValeur(c, champ)?.valeur ?? null
}

/** Résout l'identité d'une personne, en fusionnant les variantes orthographiques. */
function trouverCadre(
  ctx: Contexte,
  nom: string,
  prenom: string,
  nomAr: string,
  dateNaissance: string | null
): CadreInterne {
  const cle = nomAr && !nom
    ? 'AR' + cleArabe(nomAr)
    : 'FR' + cleNom(nom, prenom)
  const exact = ctx.parCle.get(cle)
  if (exact) return exact

  if (!nomAr && nom) {
    const n = cleLettres(nom)
    const p = cleLettres(prenom)
    for (const c of ctx.cadres) {
      if (c.cle.startsWith('AR')) continue
      const cn = cleLettres(valeurSimple(c, 'nom') ?? '')
      const cp = cleLettres(valeurSimple(c, 'prenom') ?? '')
      if (!cn) continue
      if (cn !== n && similarite(cn, n) < 0.84) continue
      if (p && cp && similarite(cp, p) < 0.75 && !cp.includes(p) && !p.includes(cp)) continue
      const dn = meilleureValeur(c, 'dateNaissance')?.valeur ?? null
      if (dn && dateNaissance && Math.abs(new Date(dn).getTime() - new Date(dateNaissance).getTime()) > 1000 * 60 * 60 * 24 * 550) continue
      if (cn !== n || (p && cp !== p)) {
        // On garde la graphie la plus riche comme clé secondaire.
        c.cle = cle
      }
      ctx.parCle.set(cle, c)
      return c
    }
  }

  const c: CadreInterne = {
    id: ctx.cadres.length + 1, cle, faits: [], affectations: [], sources: [], rangs: new Map(),
    note: null, boite: null
  }
  ctx.cadres.push(c)
  ctx.parCle.set(cle, c)
  return c
}

function enregistrerSource(ctx: Contexte, c: CadreInterne, source: string, rang: number): void {
  if (!c.sources.includes(source)) c.sources.push(source)
  const old = c.rangs.get(c.cle) ?? -1
  if (rang > old) c.rangs.set(c.cle, rang)
}

function viderValeur(s: string | null | undefined): string | null {
  if (!s) return null
  const t = s.trim()
  return !t || t === '/' || /^#+VALEUR/i.test(t) ? null : t
}

interface LigneCadre {
  nom: string
  prenom: string
  nomComplet: string
  nomAr: string
  structure: string
  code: string
  poste: string
  catSec: string
  dateNaissance: string
  dateRecrutement: string
  dateRetraite: string
  dateOccupation: string
  diplome: string
  reference: string
  observations: string
  sexe: 'M' | 'F' | null
  telephone: string
  sanctions: string
  dateNomination: string
  dateConfirmation: string
  dateReunion: string
  decision: string
  interimaire: string
  reliquats: string
  droits: string
  congeAccorde: string
  nouveauxReliquats: string
  fonctionInterim: string
  dateDepart: string
  dateRetour: string
  finInterim1: string
  finInterim2: string
  dureeInterim: string
  situation: string
  nbCandidats: string
  postePrecedent: string
  grade: string
}

/** Extrait les champs utiles d'une ligne selon la table détectée. */
function lireLigne(table: TableFeuille, ligne: LigneFeuille, nature: Nature): LigneCadre {
  const get = (c: Parameters<typeof valeur>[2]) => valeur(table, ligne, c)
  const complet = get('NOM_COMPLET')
  const nomAr = /[\u0600-\u06FF]/.test(complet) ? complet : ''
  const nomSeul = get('NOM')
  const prenomSeul = get('PRENOM')
  let nom = nomSeul
  let prenom = prenomSeul
  if (!nom && !prenom && complet && !nomAr) {
    const sep = separerNom(complet)
    nom = sep.nom
    prenom = sep.prenom
  }
  const motsPrenom = prenom.split(/\s+/).filter(Boolean)
  prenom = motsPrenom.filter((m, i) => i === 0 || m.toLowerCase() !== motsPrenom[i - 1].toLowerCase()).join(' ')
  const catSec = normaliserCatSec(get('CATSEC')) ?? get('CATSEC')
  const sexe = get('SEXE_M') ? 'M' : get('SEXE_F') ? 'F' : null
  const poste = get('POSTE')
  const reference = valeurs(table, ligne, 'REFERENCE')
  let structure = get('STRUCTURE')
  if (nature === 'EFFECTIF_DIR' && /ONZES|11WILAYAS/.test(table.nom) && get('WILAYA_ORIGINE')) {
    // rectangle « agence d'origine » inutile pour l'affectation courante
  }
  return {
    nom, prenom, nomComplet: complet, nomAr, structure, code: get('CODE'),
    poste, catSec: catSec ?? '', dateNaissance: get('DATE_NAISSANCE'),
    dateRecrutement: get('DATE_RECRUTEMENT'), dateRetraite: get('DATE_RETRAITE'),
    dateOccupation: get('DATE_OCCUPATION'), diplome: get('DIPLOME'), reference,
    observations: get('OBSERVATIONS'), sexe, telephone: get('TELEPHONE'),
    sanctions: get('SANCTIONS'), dateNomination: get('DATE_NOMINATION'),
    dateConfirmation: get('DATE_CONFIRMATION'), dateReunion: get('DATE_REUNION'),
    decision: get('DECISION') || reference, interimaire: get('INTERIMAIRE'),
    reliquats: get('RELIQUATS'), droits: get('DROITS'), congeAccorde: get('JOURS'),
    nouveauxReliquats: get('NOUVEAUX_RELIQUATS'), fonctionInterim: get('FONCTION_INTERIM'),
    dateDepart: get('DATE_DEPART'), dateRetour: get('DATE_RETOUR'),
    finInterim1: get('FIN_INTERIM_1'), finInterim2: get('FIN_INTERIM_2'),
    dureeInterim: get('DUREE_INTERIM'), situation: get('SITUATION'),
    nbCandidats: get('NB_CANDIDATS'), postePrecedent: get('WILAYA_ORIGINE'),
    grade: get('GRADE')
  }
}

/** Ajoute un cadre / une affectation à partir d'une ligne d'effectif. */
function traiterEffectif(ctx: Contexte, d: LigneCadre, nature: Nature, source: string, rang: number): void {
  const dateNaissance = versIsoDate(d.dateNaissance)
  const c = trouverCadre(ctx, d.nom, d.prenom, d.nomAr, dateNaissance)
  enregistrerSource(ctx, c, source, rang)

  const defaut: Affectation['typePoste'] = nature === 'EFFECTIF_DIR' || nature === 'EFFECTIF_AR' ? 'DIRECTEUR' : 'SOUS_DIRECTEUR'
  // Dans les listes de directeurs, « dernier poste occupé » peut mentionner un
  // CES : ce n'est pas le poste actuel, sinon le directeur est classé à tort.
  const clePoste = cleLettres(d.poste ?? '')
  const posteBrut = nature === 'EFFECTIF_DIR' && /CHARGEDETUDES|ETUDES|^CES/.test(clePoste) ? '' : d.poste
  const np = normaliserPoste(posteBrut || null, defaut)
  const structure = resoudreStructure(d.structure || null, d.code || null)
  const reference = viderValeur(d.reference)

  ajouterFait(c, 'nom', d.nom, source, rang)
  ajouterFait(c, 'prenom', d.prenom, source, rang)
  ajouterFait(c, 'nomAr', d.nomAr, source, rang)
  ajouterFait(c, 'sexe', d.sexe, source, rang)
  ajouterFait(c, 'dateNaissance', dateNaissance, source, rang)
  ajouterFait(c, 'dateRecrutement', versIsoDate(d.dateRecrutement), source, rang)
  ajouterFait(c, 'dateRetraite', versIsoDate(d.dateRetraite), source, rang)
  ajouterFait(c, 'diplome', d.diplome, source, rang)
  ajouterFait(c, 'catSec', d.catSec, source, rang)
  ajouterFait(c, 'telephone', d.telephone, source, rang)
  ajouterFait(c, 'sanctions', d.sanctions, source, rang)
  ajouterFait(c, 'dateConfirmation', versIsoDate(d.dateConfirmation), source, rang)
  ajouterFait(c, 'structureNom', structure?.nom ?? d.structure, source, rang)
  ajouterFait(c, 'poste', np?.libelle ?? d.poste, source, rang)
  ajouterFait(c, 'observations', d.observations, source, rang)
  if (structure) enregistrerStructure(ctx, structure)
  if (d.postePrecedent) ajouterFait(c, 'postePrecedent', d.postePrecedent, source, rang)

  c.affectations.push({
    structureNom: structure?.nom ?? viderValeur(d.structure),
    posteBrut: np?.libelle ?? viderValeur(d.poste),
    domaine: np?.domaine ?? null,
    posteCode: np?.code ?? null,
    typePoste: np?.type ?? defaut,
    dateOccupation: versIsoDate(d.dateOccupation) ?? versIsoDate(d.dateNomination),
    reference,
    interimaire: /INTERIM/i.test(d.interimaire) || /INTÉRIM|INTERIM/i.test(d.situation),
    source, rang
  })
}

function enregistrerStructure(ctx: Contexte, s: { cle: string; nom: string; nomAr: string | null; codeWilaya: string | null; type: Structure['type']; region: Structure['region'] }): void {
  if (!ctx.structures.has(s.cle)) {
    ctx.structures.set(s.cle, { id: ctx.structures.size + 1, ...s })
  }
}

function idStructure(ctx: Contexte, s: { cle: string } | null): number | null {
  return s ? ctx.structures.get(s.cle)?.id ?? null : null
}

function traiterEvenement(
  ctx: Contexte, d: LigneCadre, nature: Nature, source: string, rang: number, feuille: string
): void {
  const dateNaissance = versIsoDate(d.dateNaissance)
  const c = trouverCadre(ctx, d.nom, d.prenom, d.nomAr, dateNaissance)
  enregistrerSource(ctx, c, source, rang)
  ajouterFait(c, 'nom', d.nom, source, rang)
  ajouterFait(c, 'prenom', d.prenom, source, rang)
  ajouterFait(c, 'nomAr', d.nomAr, source, rang)
  ajouterFait(c, 'sexe', d.sexe, source, rang)
  ajouterFait(c, 'dateNaissance', dateNaissance, source, rang)
  ajouterFait(c, 'catSec', d.catSec, source, rang)
  ajouterFait(c, 'observations', d.observations, source, rang)
  const structure = resoudreStructure(d.structure || null, d.code || null)
  if (structure) enregistrerStructure(ctx, structure)
  const np = normaliserPoste(d.poste || null, nature === 'NOMINATION_DIR' ? 'DIRECTEUR' : 'SOUS_DIRECTEUR')
  const date = versIsoDate(
    nature === 'CONFIRMATION_SD' ? d.dateConfirmation : d.dateNomination || d.dateConfirmation
  )
  const annee = date ? +date.slice(0, 4) : anneeDepuisFeuille(feuille)
  const reference = viderValeur(d.decision || d.reference)

  c.affectations.push({
    structureNom: structure?.nom ?? viderValeur(d.structure),
    posteBrut: np?.libelle ?? viderValeur(d.poste),
    domaine: np?.domaine ?? null,
    posteCode: np?.code ?? null,
    typePoste: np?.type ?? 'SOUS_DIRECTEUR',
    dateOccupation: date,
    reference,
    interimaire: nature === 'INTERIM_SD',
    source, rang
  })

  ctx.evenements.push({
    id: ctx.evenements.length + 1,
    cadreId: c.id,
    type: nature === 'CONFIRMATION_SD' ? 'CONFIRMATION' : nature === 'INTERIM_SD' ? 'INTERIM' : 'NOMINATION',
    niveau: nature === 'NOMINATION_DIR' ? 'DIRECTEUR' : 'SOUS_DIRECTEUR',
    date, annee,
    structureId: idStructure(ctx, structure),
    structureNom: structure?.nom ?? viderValeur(d.structure),
    poste: np?.libelle ?? viderValeur(d.poste),
    domaine: np?.domaine ?? null,
    catSec: viderValeur(d.catSec),
    motif: null,
    decision: reference,
    dateReunion: versIsoDate(d.dateReunion),
    nbCandidats: versNombre(d.nbCandidats),
    finInterim1: versIsoDate(d.finInterim1),
    finInterim2: versIsoDate(d.finInterim2),
    dureeInterim: viderValeur(d.dureeInterim),
    situation: viderValeur(d.situation),
    observations: viderValeur(d.observations),
    source
  })
}

function anneeDepuisFeuille(feuille: string): number | null {
  const m = feuille.match(/(20\d{2})/)
  return m ? +m[1] : null
}

function traiterConge(ctx: Contexte, d: LigneCadre, source: string, rang: number, feuille: string): void {
  const c = trouverCadre(ctx, d.nom, d.prenom, d.nomAr, versIsoDate(d.dateNaissance))
  enregistrerSource(ctx, c, source, rang)
  ajouterFait(c, 'nom', d.nom, source, rang)
  ajouterFait(c, 'prenom', d.prenom, source, rang)
  ajouterFait(c, 'nomAr', d.nomAr, source, rang)
  ajouterFait(c, 'dateNaissance', versIsoDate(d.dateNaissance), source, rang)
  ajouterFait(c, 'telephone', d.telephone, source, rang)
  const structure = resoudreStructure(d.structure || null, d.code || null)
  if (structure) enregistrerStructure(ctx, structure)
  const depart = versIsoDate(d.dateDepart)
  ctx.conges.push({
    id: ctx.conges.length + 1,
    cadreId: c.id,
    structureId: idStructure(ctx, structure),
    structureNom: structure?.nom ?? viderValeur(d.structure),
    exercice: anneeDepuisFeuille(feuille) ? String(anneeDepuisFeuille(feuille)) : (depart ? depart.slice(0, 4) : null),
    dateDepart: depart,
    dateRetour: versIsoDate(d.dateRetour),
    joursAccordes: versNombre(d.congeAccorde),
    reliquats: versNombre(d.reliquats),
    droits: versNombre(d.droits),
    nouveauxReliquats: versNombre(d.nouveauxReliquats),
    interimaire: viderValeur(d.interimaire),
    interimaireFonction: viderValeur(d.fonctionInterim),
    telephone: viderValeur(d.telephone),
    observations: viderValeur(d.observations),
    source
  })
}

interface FeuilleLegere {
  rowCount: number
  columnCount: number
  getRow: (n: number) => { getCell: (n: number) => { value: unknown } }
}

/** Les listes de référence n'ont pas d'en-tête : ce sont des paires code / libellé. */
function traiterReference(ctx: Contexte, ws: FeuilleLegere): void {
  const maxLig = Math.min(ws.rowCount || 0, 300)
  const maxCol = Math.min(ws.columnCount || 0, 20)
  for (let r = 1; r <= maxLig; r++) {
    const cells: string[] = []
    for (let c = 1; c <= maxCol; c++) cells.push(texteCellule(ws.getRow(r).getCell(c).value))
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const code = cells[i]
      const nom = cells[i + 1]
      if (!nom || !/^\d{1,2}$/.test(code.trim())) continue
      const s = resoudreStructure(nom, code)
      if (s) enregistrerStructure(ctx, s)
    }
  }
}

/** Liste les classeurs source d'un dossier, triés par nom. */
export function listerFichiersSource(dossier: string): string[] {
  return fs.readdirSync(dossier)
    .filter((f) => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'))
    .sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Importe tous les classeurs d'un dossier, sauf ceux explicitement exclus. */
export async function importerDossier(
  dossier: string,
  exclues: readonly string[] = []
): Promise<{ jeu: Jeu; rapport: RapportImport }> {
  const debut = Date.now()
  const ctx = nouveauContexte()
  const excluesNormalisees = new Set(exclues.map((f) => f.toLocaleLowerCase('fr')))
  const fichiers = listerFichiersSource(dossier)
    .filter((f) => !excluesNormalisees.has(f.toLocaleLowerCase('fr')))

  for (const fichier of fichiers) {
    const chemin = path.join(dossier, fichier)
    let wb
    try {
      wb = await lireClasseur(chemin)
      ctx.fichiersLus++
    } catch (e) {
      ctx.erreurs.push({ fichier, erreur: e instanceof Error ? e.message : String(e) })
      continue
    }

    for (const ws of wb.worksheets) {
      const regle = regleFeuille(fichier, ws.name)
      const source = sourceLabel(fichier, ws.name)
      const src: SourceFichier = {
        id: ctx.sources.length + 1,
        fichier, feuille: ws.name,
        nature: regle.nature, lignes: 0, rang: regle.rang,
        ignoree: regle.nature === 'IGNOREE',
        remarque: regle.remarque ?? null
      }
      ctx.sources.push(src)
      if (regle.nature === 'IGNOREE') continue

      let table: TableFeuille | null = null
      try {
        table = lireTable(ws)
      } catch (e) {
        src.remarque = `Erreur de lecture : ${e instanceof Error ? e.message : String(e)}`
        continue
      }
      if (!table || !table.lignes.length) {
        src.ignoree = true
        src.remarque = src.remarque ?? 'Aucune ligne exploitable'
        continue
      }
      src.lignes = table.lignes.length

      if (regle.nature === 'REFERENCE') {
        traiterReference(ctx, ws)
        src.lignes = ctx.structures.size
        continue
      }

      for (const ligne of table.lignes) {
        const d = lireLigne(table, ligne, regle.nature)
        if (!d.nom && !d.prenom && !d.nomComplet && !d.nomAr) continue
        switch (regle.nature) {
          case 'NOMINATION_SD':
          case 'INTERIM_SD':
          case 'NOMINATION_DIR':
          case 'CONFIRMATION_SD':
            if (!d.nom && !d.prenom && !d.nomComplet) continue
            traiterEvenement(ctx, d, regle.nature, source, regle.rang, ws.name)
            break
          case 'CONGE':
            if (!d.nom && !d.prenom && !d.nomComplet) continue
            traiterConge(ctx, d, source, regle.rang, ws.name)
            break
          case 'CES':
          case 'EFFECTIF_DIR':
          case 'EFFECTIF_SD':
          case 'EFFECTIF_MIXTE':
          case 'EFFECTIF_AR':
            traiterEffectif(ctx, d, regle.nature, source, regle.rang)
            break
        }
      }
    }
  }

  const { cadres, conflits } = construireCadres(ctx)
  const jeu: Jeu = {
    cadres,
    structures: [...ctx.structures.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    evenements: ctx.evenements,
    conges: ctx.conges,
    conflits,
    sources: ctx.sources,
    meta: { importeLe: new Date().toISOString(), dossier, ageRetraite: 60 }
  }

  const rapport: RapportImport = {
    ok: ctx.erreurs.length === 0,
    message: ctx.erreurs.length
      ? `${ctx.erreurs.length} fichier(s) illisible(s) ; import terminé avec les autres.`
      : 'Import terminé.',
    fichiersLus: ctx.fichiersLus,
    fichiersEnErreur: ctx.erreurs,
    cadres: cadres.length,
    evenements: ctx.evenements.length,
    conges: ctx.conges.length,
    conflits: conflits.length,
    dureeMs: Date.now() - debut
  }
  return { jeu, rapport }
}

function nettoyerIdentite(nom: string, prenom: string): { nom: string; prenom: string } {
  const uniq = (mots: string[]) => mots.filter((m, i) => i === 0 || m.toLowerCase() !== mots[i - 1].toLowerCase())
  const n = uniq(nom.split(/\s+/).filter(Boolean))
  const p = uniq(prenom.split(/\s+/).filter(Boolean))
  while (n.length > 1 && p.length && n[n.length - 1].toLowerCase() === p[0].toLowerCase()) n.pop()
  return { nom: n.join(' '), prenom: p.join(' ') }
}

function construireCadres(ctx: Contexte): { cadres: Cadre[]; conflits: Conflit[] } {
  const cadres: Cadre[] = []
  const conflits: Conflit[] = []

  for (const c of ctx.cadres) {
    const get = (ch: ChampSuivi) => meilleureValeur(c, ch)
    const identite = nettoyerIdentite(get('nom')?.valeur ?? '', get('prenom')?.valeur ?? '')
    const nom = identite.nom
    const prenom = identite.prenom
    const nomAr = get('nomAr')?.valeur ?? null
    const dateNaissance = get('dateNaissance')?.valeur ?? null
    const dateRetraite = get('dateRetraite')?.valeur ?? null
    const poste = get('poste')?.valeur ?? null
    const structureNom = get('structureNom')?.valeur ?? null

    const aff = c.affectations.length
      ? c.affectations.reduce((a, b) => (b.rang > a.rang ? b : a))
      : null
    const structure = aff?.structureNom ? resoudreStructure(aff.structureNom) : null
    if (structure) enregistrerStructure(ctx, structure)
    const np = normaliserPoste(aff?.posteBrut ?? poste)

    // Conflits : valeurs divergentes pour un même champ, la plus prioritaire étant retenue.
    for (const champ of CHAMPS_SUIVIS) {
      const valeursDistinctes = new Map<string, Fait[]>()
      for (const f of c.faits.filter((x) => x.champ === champ)) {
        const k = cleLettres(f.valeur) || cleArabe(f.valeur)
        if (!k) continue
        if (!valeursDistinctes.has(k)) valeursDistinctes.set(k, [])
        valeursDistinctes.get(k)!.push(f)
      }
      if (valeursDistinctes.size < 2) continue
      const groupes = [...valeursDistinctes.values()].sort((a, b) => Math.max(...b.map((f) => f.rang)) - Math.max(...a.map((f) => f.rang)))
      const retenue = groupes[0].reduce((a, b) => (b.rang > a.rang ? b : a)).valeur
      const vs: Valeur[] = groupes.map((g) => {
        const meilleur = g.reduce((a, b) => (b.rang > a.rang ? b : a))
        return { valeur: meilleur.valeur, source: meilleur.source }
      })
      conflits.push({
        id: conflits.length + 1,
        cadreId: c.id,
        champ,
        valeurs: vs,
        retenue,
        resolu: false
      })
    }

    const rangMax = c.rangs.get(c.cle) ?? 0
    const derniereAnnee = ctx.evenements.filter((e) => e.cadreId === c.id).reduce((m, e) => Math.max(m, e.annee ?? 0), 0)
    const enPoste = !dateRetraite || dateRetraite > new Date().toISOString().slice(0, 10)
      ? rangMax >= 70 || derniereAnnee >= 2024
      : false

    const affectation: Affectation | null = aff && (aff.structureNom || aff.posteBrut) ? {
      structureId: idStructure(ctx, structure),
      structureNom: structure?.nom ?? aff.structureNom,
      poste: np?.libelle ?? aff.posteBrut,
      posteCode: np?.code ?? aff.posteCode,
      domaine: np?.domaine ?? aff.domaine,
      typePoste: np?.type ?? aff.typePoste,
      dateOccupation: aff.dateOccupation,
      reference: aff.reference,
      interimaire: aff.interimaire,
      source: aff.source
    } : null

    const observations = [...new Set(c.faits.filter((f) => f.champ === 'observations').map((f) => f.valeur))]
    cadres.push({
      id: c.id,
      cle: c.cle,
      nom,
      prenom,
      nomComplet: nomAr && !nom ? nomAr : `${nom} ${prenom}`.trim(),
      nomAr,
      sexe: (get('sexe')?.valeur as Cadre['sexe']) ?? null,
      dateNaissance,
      dateRecrutement: get('dateRecrutement')?.valeur ?? null,
      dateRetraite,
      diplome: get('diplome')?.valeur ?? null,
      catSec: get('catSec')?.valeur ?? null,
      telephone: get('telephone')?.valeur ?? null,
      dateConfirmation: get('dateConfirmation')?.valeur ?? null,
      sanctions: get('sanctions')?.valeur ?? null,
      postePrecedent: get('postePrecedent')?.valeur ?? null,
      boite: c.boite,
      observations: observations.length ? observations.join(' | ') : null,
      notes: c.note,
      enPoste,
      affectation,
      sources: [...new Set(c.sources)],
      nbConflits: conflits.filter((x) => x.cadreId === c.id).length,
      modifieManuellement: false
    })
  }

  return { cadres, conflits }
}

export function resumeNature(n: Nature): string {
  return LIBELLES_NATURE[n]
}
