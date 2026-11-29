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
  'nom', 'prenom', 'nomAr', 'sexe', 'numero', 'dateNaissance', 'dateRecrutement', 'dateRetraite',
  'diplome', 'catSec', 'grade', 'age', 'telephone', 'dateConfirmation', 'sanctions',
  'postePrecedent', 'agenceOrigine', 'structureNom', 'poste', 'observations'
] as const

type ChampSuivi = (typeof CHAMPS_SUIVIS)[number]

// Le N° est un index de ligne propre à chaque feuille : deux feuilles peuvent
// donner des numéros différents pour la même personne sans que ce soit un conflit.
const CHAMPS_SANS_CONFLIT = new Set<ChampSuivi>(['numero'])

// Toutes les feuilles des classeurs de directeurs sont des sources de directeurs,
// même quand une cellule littérale contient un libellé « S/D » historique.
function estSourceDirecteur(nature: Nature): boolean {
  return nature === 'NOMINATION_DIR' || nature === 'EFFECTIF_DIR' || nature === 'EFFECTIF_AR'
}

// Les classeurs de sous-directeurs sont des sources de sous-directeurs, même
// si une cellule littérale contient « DIRECTEUR ».
function estSourceSousDirecteur(nature: Nature): boolean {
  return nature === 'NOMINATION_SD' || nature === 'INTERIM_SD' ||
    nature === 'CONFIRMATION_SD' || nature === 'EFFECTIF_SD'
}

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
  lignesParSource: Map<string, number[]>
  rangs: Map<string, number>
  note: string | null
  boite: string | null
}

interface Contexte {
  cadres: CadreInterne[]
  parCle: Map<string, CadreInterne>
  /** Une personne peut être écrite en arabe dans une feuille et en français dans une autre. */
  parDateStructure: Map<string, CadreInterne>
  evenements: Evenement[]
  conges: Conge[]
  sources: SourceFichier[]
  structures: Map<string, Structure>
  codeParLigne: Map<string, string>
  erreurs: { fichier: string; erreur: string }[]
  fichiersLus: number
}

function nouveauContexte(): Contexte {
  return {
    cadres: [], parCle: new Map(), parDateStructure: new Map(), evenements: [], conges: [], sources: [],
    structures: new Map(), codeParLigne: new Map(), erreurs: [], fichiersLus: 0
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
  dateNaissance: string | null,
  codeWilaya: string | null = null,
  boite: string | null = null
): CadreInterne {
  const enregistrer = (c: CadreInterne): CadreInterne => {
    if (boite && !c.boite) c.boite = boite
    if (dateNaissance && codeWilaya) {
      const k = `${dateNaissance}|${codeWilaya}`
      if (!ctx.parDateStructure.has(k)) ctx.parDateStructure.set(k, c)
    }
    return c
  }
  const cle = nomAr && !nom
    ? 'AR' + cleArabe(nomAr)
    : 'FR' + cleNom(nom, prenom)
  const exact = ctx.parCle.get(cle)
  if (exact) return enregistrer(exact)

  // Les listes arabes ne portent que le nom en arabe : on retrouve la même
  // personne par date de naissance + agence, sans créer un doublon.
  if (nomAr && !nom && dateNaissance && codeWilaya) {
    const deja = ctx.parDateStructure.get(`${dateNaissance}|${codeWilaya}`)
    if (deja) {
      if (boite && !deja.boite) deja.boite = boite
      return deja
    }
  }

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
      return enregistrer(c)
    }
  }

  const c: CadreInterne = {
    id: ctx.cadres.length + 1, cle, faits: [], affectations: [], sources: [], lignesParSource: new Map(), rangs: new Map(),
    note: null, boite: boite || null
  }
  ctx.cadres.push(c)
  ctx.parCle.set(cle, c)
  return enregistrer(c)
}

function enregistrerSource(ctx: Contexte, c: CadreInterne, source: string, rang: number): void {
  if (!c.sources.includes(source)) c.sources.push(source)
  const old = c.rangs.get(c.cle) ?? -1
  if (rang > old) c.rangs.set(c.cle, rang)
}

function enregistrerLigne(ctx: Contexte, c: CadreInterne, source: string, ligne: number, code: string): void {
  const lignes = c.lignesParSource.get(source) ?? []
  if (!lignes.includes(ligne)) lignes.push(ligne)
  c.lignesParSource.set(source, lignes)
  if (code) ctx.codeParLigne.set(`${source}#${ligne}`, code)
}

function viderValeur(s: string | null | undefined): string | null {
  if (!s) return null
  const t = s.trim()
  return !t || t === '/' || /^#+VALEUR/i.test(t) ? null : t
}

interface LigneCadre {
  nom: string
  prenom: string
  boite: string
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
  agenceOrigine: string
  grade: string
  age: string
  numero: string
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
  // Quand la feuille a une colonne « poste actuel », c'est elle qui fait foi :
  // « dernier poste occupé » est uniquement l'historique (ex. ALLAMI Said,
  // ancien directeur devenu assistant). Sans colonne courante, on garde `POSTE`.
  const poste = table.colonnes.has('POSTE_ACTUEL') ? get('POSTE_ACTUEL') : get('POSTE')
  const reference = valeurs(table, ligne, 'REFERENCE')
  const structure = get('STRUCTURE')
  return {
    nom, prenom, nomComplet: complet, nomAr, structure, boite: get('BOITE'), code: get('CODE'),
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
    nbCandidats: get('NB_CANDIDATS'),
    // Chaque champ provient d'une colonne du fichier ; aucune valeur n'est déduite.
    postePrecedent: get('POSTE'), agenceOrigine: get('WILAYA_ORIGINE'),
    grade: get('GRADE'), age: get('AGE'), numero: get('NUMERO')
  }
}

/** Ajoute un cadre / une affectation à partir d'une ligne d'effectif. */
function traiterEffectif(ctx: Contexte, d: LigneCadre, nature: Nature, source: string, rang: number): CadreInterne {
  const dateNaissance = versIsoDate(d.dateNaissance)
  const structure = resoudreStructure(d.structure || null, d.code || null)
  const c = trouverCadre(ctx, d.nom, d.prenom, d.nomAr, dateNaissance, structure?.codeWilaya ?? null, d.boite || null)
  enregistrerSource(ctx, c, source, rang)

  // Aucune valeur n'est inventée : si la cellule est vide, le champ reste vide.
  // « Fonction » est une cellule littérale des listes de directeurs.
  const posteBrut = viderValeur(d.poste) ?? (
    nature === 'EFFECTIF_DIR' || nature === 'EFFECTIF_SD' ? viderValeur(d.fonctionInterim) : null
  )
  // Le rôle interne est déduit de la nature de la feuille, jamais affiché
  // comme un poste inventé : le libellé affiché reste la cellule littérale.
  const estDirecteur = estSourceDirecteur(nature)
  const estSousDirecteur = estSourceSousDirecteur(nature)
  const defaut = estDirecteur ? 'DIRECTEUR' : estSousDirecteur ? 'SOUS_DIRECTEUR' : undefined
  const np = normaliserPoste(posteBrut, defaut)
  const reference = viderValeur(d.reference)

  ajouterFait(c, 'nom', d.nom, source, rang)
  ajouterFait(c, 'prenom', d.prenom, source, rang)
  ajouterFait(c, 'nomAr', d.nomAr, source, rang)
  ajouterFait(c, 'sexe', d.sexe, source, rang)
  ajouterFait(c, 'numero', d.numero, source, rang)
  ajouterFait(c, 'dateNaissance', dateNaissance, source, rang)
  ajouterFait(c, 'dateRecrutement', versIsoDate(d.dateRecrutement), source, rang)
  ajouterFait(c, 'dateRetraite', versIsoDate(d.dateRetraite), source, rang)
  ajouterFait(c, 'diplome', d.diplome, source, rang)
  ajouterFait(c, 'catSec', d.catSec, source, rang)
  ajouterFait(c, 'grade', d.grade, source, rang)
  ajouterFait(c, 'age', d.age, source, rang)
  ajouterFait(c, 'telephone', d.telephone, source, rang)
  ajouterFait(c, 'sanctions', d.sanctions, source, rang)
  ajouterFait(c, 'dateConfirmation', versIsoDate(d.dateConfirmation), source, rang)
  ajouterFait(c, 'structureNom', viderValeur(d.structure), source, rang)
  ajouterFait(c, 'poste', posteBrut, source, rang)
  ajouterFait(c, 'observations', d.observations, source, rang)
  if (structure) enregistrerStructure(ctx, structure)
  ajouterFait(c, 'postePrecedent', d.postePrecedent, source, rang)
  ajouterFait(c, 'agenceOrigine', d.agenceOrigine, source, rang)

  c.affectations.push({
    structureNom: viderValeur(d.structure),
    posteBrut,
    domaine: np?.domaine ?? null,
    posteCode: np?.code ?? null,
    typePoste: defaut ?? np?.type ?? 'AUTRE',
    dateOccupation: versIsoDate(d.dateOccupation) ?? versIsoDate(d.dateNomination),
    reference,
    interimaire: /INTERIM/i.test(d.interimaire) || /INTÉRIM|INTERIM/i.test(d.situation),
    source, rang
  })
  return c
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
): CadreInterne {
  const dateNaissance = versIsoDate(d.dateNaissance)
  const structure = resoudreStructure(d.structure || null, d.code || null)
  const c = trouverCadre(ctx, d.nom, d.prenom, d.nomAr, dateNaissance, structure?.codeWilaya ?? null, d.boite || null)
  enregistrerSource(ctx, c, source, rang)
  ajouterFait(c, 'nom', d.nom, source, rang)
  ajouterFait(c, 'prenom', d.prenom, source, rang)
  ajouterFait(c, 'nomAr', d.nomAr, source, rang)
  ajouterFait(c, 'sexe', d.sexe, source, rang)
  ajouterFait(c, 'numero', d.numero, source, rang)
  ajouterFait(c, 'dateNaissance', dateNaissance, source, rang)
  ajouterFait(c, 'catSec', d.catSec, source, rang)
  ajouterFait(c, 'grade', d.grade, source, rang)
  ajouterFait(c, 'age', d.age, source, rang)
  ajouterFait(c, 'postePrecedent', d.postePrecedent, source, rang)
  ajouterFait(c, 'agenceOrigine', d.agenceOrigine, source, rang)
  ajouterFait(c, 'observations', d.observations, source, rang)
  if (structure) enregistrerStructure(ctx, structure)
  const estDirecteur = estSourceDirecteur(nature)
  const estSousDirecteur = estSourceSousDirecteur(nature)
  const defaut = estDirecteur ? 'DIRECTEUR' : estSousDirecteur ? 'SOUS_DIRECTEUR' : undefined
  const np = normaliserPoste(d.poste || null, defaut)
  const date = versIsoDate(
    nature === 'CONFIRMATION_SD' ? d.dateConfirmation : d.dateNomination || d.dateConfirmation
  )
  const annee = date ? +date.slice(0, 4) : anneeDepuisFeuille(feuille)
  const reference = viderValeur(d.decision || d.reference)

  c.affectations.push({
    structureNom: viderValeur(d.structure),
    posteBrut: viderValeur(d.poste),
    domaine: np?.domaine ?? null,
    posteCode: np?.code ?? null,
    typePoste: defaut ?? np?.type ?? 'AUTRE',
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
    poste: viderValeur(d.poste),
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
  return c
}

function anneeDepuisFeuille(feuille: string): number | null {
  const m = feuille.match(/(20\d{2})/)
  return m ? +m[1] : null
}

function traiterConge(ctx: Contexte, d: LigneCadre, source: string, rang: number, feuille: string): CadreInterne {
  const dateNaissance = versIsoDate(d.dateNaissance)
  const structure = resoudreStructure(d.structure || null, d.code || null)
  const c = trouverCadre(ctx, d.nom, d.prenom, d.nomAr, dateNaissance, structure?.codeWilaya ?? null, d.boite || null)
  enregistrerSource(ctx, c, source, rang)
  ajouterFait(c, 'nom', d.nom, source, rang)
  ajouterFait(c, 'prenom', d.prenom, source, rang)
  ajouterFait(c, 'nomAr', d.nomAr, source, rang)
  ajouterFait(c, 'numero', d.numero, source, rang)
  ajouterFait(c, 'dateNaissance', dateNaissance, source, rang)
  ajouterFait(c, 'grade', d.grade, source, rang)
  ajouterFait(c, 'age', d.age, source, rang)
  ajouterFait(c, 'postePrecedent', d.postePrecedent, source, rang)
  ajouterFait(c, 'agenceOrigine', d.agenceOrigine, source, rang)
  ajouterFait(c, 'telephone', d.telephone, source, rang)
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
  return c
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

/** Fusionne les listes arabes avec la liste française du même classeur. */
function fusionnerListesArabes(ctx: Contexte): void {
  const remplacements = new Map<number, number>()
  const aSupprimer = new Set<CadreInterne>()
  const parLigne = new Map<string, CadreInterne>()
  for (const c of ctx.cadres) {
    for (const [source, lignes] of c.lignesParSource) {
      for (const n of lignes) parLigne.set(`${source}#${n}`, c)
    }
  }

  const lignesDe = (source: string): number[] => {
    const lignes = new Set<number>()
    for (const c of ctx.cadres) for (const n of c.lignesParSource.get(source) ?? []) lignes.add(n)
    return [...lignes].sort((a, b) => a - b)
  }
  const codeDe = (source: string, ligne: number): string => ctx.codeParLigne.get(`${source}#${ligne}`) ?? ''

  const fusionner = (src: CadreInterne, cible: CadreInterne): void => {
    if (aSupprimer.has(src) || aSupprimer.has(cible)) return
    cible.faits.push(...src.faits)
    cible.affectations.push(...src.affectations)
    for (const s of src.sources) if (!cible.sources.includes(s)) cible.sources.push(s)
    for (const [cle, rang] of src.rangs) if (rang > (cible.rangs.get(cle) ?? -1)) cible.rangs.set(cle, rang)
    cible.note = cible.note ?? src.note
    cible.boite = cible.boite ?? src.boite
    for (const [cle, c] of ctx.parCle) if (c === src) ctx.parCle.set(cle, cible)
    remplacements.set(src.id, cible.id)
    aSupprimer.add(src)
  }

  for (const arabe of ctx.sources.filter((s) => !s.ignoree && s.nature === 'EFFECTIF_AR')) {
    const sourceAr = sourceLabel(arabe.fichier, arabe.feuille)
    const fr = ctx.sources
      .filter((s) => !s.ignoree && s.fichier === arabe.fichier && s.nature === 'EFFECTIF_DIR')
      .sort((a, b) => b.rang - a.rang)[0]
    if (!fr) continue
    const sourceFr = sourceLabel(fr.fichier, fr.feuille)

    const parCode = new Map<string, number[]>()
    for (const ligne of lignesDe(sourceFr)) {
      const code = codeDe(sourceFr, ligne)
      parCode.set(code, [...(parCode.get(code) ?? []), ligne])
    }
    const dejaUtilises = new Set<number>()
    for (const ligneAr of lignesDe(sourceAr)) {
      const groupe = parCode.get(codeDe(sourceAr, ligneAr)) ?? []
      const ligneFr = groupe.find((n) => !dejaUtilises.has(n))
      if (ligneFr === undefined) continue
      dejaUtilises.add(ligneFr)
      const src = parLigne.get(`${sourceAr}#${ligneAr}`)
      const cible = parLigne.get(`${sourceFr}#${ligneFr}`)
      if (src && cible && src !== cible && src.cle.startsWith('AR')) fusionner(src, cible)
    }
  }

  // Les feuilles arabes sans vis-à-vis français sont rapprochées par date et structure.
  const index = new Map<string, CadreInterne[]>()
  for (const c of ctx.cadres) {
    if (c.cle.startsWith('AR')) continue
    const date = meilleureValeur(c, 'dateNaissance')?.valeur
    if (!date) continue
    const aff = c.affectations.length ? c.affectations.reduce((a, b) => (b.rang > a.rang ? b : a)) : null
    const structure = resoudreStructure(aff?.structureNom ?? meilleureValeur(c, 'structureNom')?.valeur ?? null)
    const cle = `${date}|${structure?.cle ?? ''}`
    index.set(cle, [...(index.get(cle) ?? []), c])
  }
  for (const src of ctx.cadres.filter((c) => c.cle.startsWith('AR') && !aSupprimer.has(c))) {
    const date = meilleureValeur(src, 'dateNaissance')?.valeur
    if (!date) continue
    const aff = src.affectations.length ? src.affectations.reduce((a, b) => (b.rang > a.rang ? b : a)) : null
    const structure = resoudreStructure(aff?.structureNom ?? meilleureValeur(src, 'structureNom')?.valeur ?? null)
    const groupe = index.get(`${date}|${structure?.cle ?? ''}`) ?? []
    const cible = groupe.find((c) => !aSupprimer.has(c))
    if (cible) fusionner(src, cible)
  }

  if (!aSupprimer.size) return
  ctx.cadres = ctx.cadres.filter((c) => !aSupprimer.has(c))
  for (const e of ctx.evenements) if (remplacements.has(e.cadreId)) e.cadreId = remplacements.get(e.cadreId)!
  for (const g of ctx.conges) if (remplacements.has(g.cadreId)) g.cadreId = remplacements.get(g.cadreId)!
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
        let cadre: CadreInterne | null = null
        switch (regle.nature) {
          case 'NOMINATION_SD':
          case 'INTERIM_SD':
          case 'NOMINATION_DIR':
          case 'CONFIRMATION_SD':
            if (!d.nom && !d.prenom && !d.nomComplet) continue
            cadre = traiterEvenement(ctx, d, regle.nature, source, regle.rang, ws.name)
            break
          case 'CONGE':
            if (!d.nom && !d.prenom && !d.nomComplet) continue
            cadre = traiterConge(ctx, d, source, regle.rang, ws.name)
            break
          case 'CES':
          case 'EFFECTIF_DIR':
          case 'EFFECTIF_SD':
          case 'EFFECTIF_MIXTE':
          case 'EFFECTIF_AR':
            cadre = traiterEffectif(ctx, d, regle.nature, source, regle.rang)
            break
        }
        if (cadre) enregistrerLigne(ctx, cadre, source, ligne.numero, d.code)
      }
    }
  }

  fusionnerListesArabes(ctx)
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
    const structure = (aff?.structureNom ? resoudreStructure(aff.structureNom) : null)
      ?? (structureNom ? resoudreStructure(structureNom) : null)
    if (structure) enregistrerStructure(ctx, structure)
    const posteFinal = aff?.posteBrut ?? poste
    const np = normaliserPoste(posteFinal)

    // Conflits : valeurs divergentes pour un même champ, la plus prioritaire étant retenue.
    for (const champ of CHAMPS_SUIVIS) {
      if (CHAMPS_SANS_CONFLIT.has(champ)) continue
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
      structureNom: structureNom ?? aff.structureNom,
      poste: posteFinal,
      posteCode: np?.code ?? aff.posteCode,
      domaine: np?.domaine ?? aff.domaine,
      // Le type de la source retenue fait foi, même si le libellé littéral du
      // poste contient « S/D » ou « DIRECTEUR » ; les autres sources gardent
      // leur type calculé.
      typePoste: aff?.typePoste === 'DIRECTEUR' || aff?.typePoste === 'SOUS_DIRECTEUR'
        ? aff.typePoste
        : np?.type ?? aff?.typePoste ?? 'AUTRE',
      dateOccupation: aff.dateOccupation,
      reference: aff.reference,
      interimaire: aff.interimaire,
      source: aff.source
    } : null

    const observations = get('observations')?.valeur ?? null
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
      numero: get('numero')?.valeur ?? null,
      grade: get('grade')?.valeur ?? null,
      age: get('age')?.valeur ?? null,
      agenceOrigine: get('agenceOrigine')?.valeur ?? null,
      telephone: get('telephone')?.valeur ?? null,
      dateConfirmation: get('dateConfirmation')?.valeur ?? null,
      sanctions: get('sanctions')?.valeur ?? null,
      postePrecedent: get('postePrecedent')?.valeur ?? null,
      boite: c.boite,
      observations,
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
