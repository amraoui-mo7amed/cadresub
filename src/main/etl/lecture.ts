// Lecture générique des classeurs : détection de l'en-tête, normalisation des
// libellés de colonnes (français / arabe) et extraction des lignes utiles.
import ExcelJS from 'exceljs'
import { cleLettres, versIsoDate } from './referentiel'

export type Champ =
  | 'NUMERO'
  | 'BOITE'
  | 'CODE'
  | 'STRUCTURE'
  | 'WILAYA_ORIGINE'
  | 'NOM'
  | 'PRENOM'
  | 'NOM_COMPLET'
  | 'SEXE_M'
  | 'SEXE_F'
  | 'POSTE'
  | 'POSTE_ACTUEL'
  | 'CATSEC'
  | 'DATE_NOMINATION'
  | 'DATE_CONFIRMATION'
  | 'DATE_REUNION'
  | 'DATE_NAISSANCE'
  | 'DATE_RECRUTEMENT'
  | 'DATE_RETRAITE'
  | 'DATE_OCCUPATION'
  | 'DIPLOME'
  | 'GRADE'
  | 'REFERENCE'
  | 'OBSERVATIONS'
  | 'SANCTIONS'
  | 'AGE'
  | 'DATE_DEPART'
  | 'DATE_RETOUR'
  | 'JOURS'
  | 'RELIQUATS'
  | 'DROITS'
  | 'NOUVEAUX_RELIQUATS'
  | 'INTERIMAIRE'
  | 'FONCTION_INTERIM'
  | 'TELEPHONE'
  | 'DECISION'
  | 'FIN_INTERIM_1'
  | 'FIN_INTERIM_2'
  | 'DUREE_INTERIM'
  | 'SITUATION'
  | 'NB_CANDIDATS'

export interface LigneFeuille {
  numero: number
  valeurs: unknown[]
  textes: string[]
}

export interface TableFeuille {
  nom: string
  enteteLigne: number
  colonnes: Map<Champ, number[]>
  lignes: LigneFeuille[]
  /** Toutes les lignes sous forme textuelle (utile pour les compatibilités). */
  brutes: string[][]
}

/** Valeur d'une cellule Excel sous forme textuelle normalisée. */
export function texteCellule(v: unknown): string {
  if (v == null) return ''
  if (v instanceof Date) return versIsoDate(v) ?? ''
  if (typeof v === 'number') return String(v)
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim()
  if (typeof v === 'boolean') return v ? 'VRAI' : 'FAUX'
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    for (const k of ['text', 'result', 'richText', 'hyperlink']) {
      const x = o[k]
      if (typeof x === 'string' && x.trim()) return x.replace(/\s+/g, ' ').trim()
      if (k === 'richText' && Array.isArray(x)) {
        return x.map((p) => (p && typeof p === 'object' ? String((p as Record<string, unknown>).text ?? '') : '')).join('').replace(/\s+/g, ' ').trim()
      }
      if (x instanceof Date) return versIsoDate(x) ?? ''
      if (typeof x === 'number') return String(x)
    }
  }
  return ''
}

/** Clé de comparaison pour un libellé d'en-tête, français ou arabe. */
export function cleEntete(s: string): string {
  if (/[\u0600-\u06FF]/.test(s)) {
    return s
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[^\u0621-\u064A0-9]/g, '')
  }
  return cleLettres(s)
}

type Alias = [RegExp, Champ]

const ALIAS: Alias[] = [
  [/^N$|NUMERO|ORDRE/, 'NUMERO'],
  [/^BTEN$|^BTE$|^BOITE$|^BOITEN$/, 'BOITE'],
  [/^CODEAGENCE$|^CODEW$|^CODEWILAYA$|^CODE$|^W$|^CODEAG$/ , 'CODE'],
  [/^WILAYA$|^AGENCE$|AGENCEETETABLISSEMENT|AGENCESETETABLISSEMENTS|AGENCEOUETABLISSEMENT|ETABLISSEMENT|STRUCTURE|AGENCES/, 'STRUCTURE'],
  [/AGENCEDORIGINE|AGENCEORIGINE/, 'WILAYA_ORIGINE'],
  [/^NOMCOMPLET$|^NOMETPRENOM|^NOMSET?PRENOM|^NOMPRENOM|NOMETPRENOMS|NOMSPRENOM|NOMETPRENOM|NOMS/, 'NOM_COMPLET'],
  [/^PRENOMS?$/, 'PRENOM'],
  [/^NOM$/, 'NOM'],
  [/^SEXEM$|^M$/, 'SEXE_M'],
  [/^SEXEF$|^F$/, 'SEXE_F'],
  // Le poste courant est prioritaire sur « dernier poste occupé » (historique).
  [/ACTUELLEMENT|POSTEDETRAVAILACTUEL|POSTEACTUEL|POSTECOURANT/, 'POSTE_ACTUEL'],
  [/^POSTE$|^POSTECONCERNE$|POTEOCCUPE|POSTEOCCUPE|DERNIERPOSTEOCCUPE/, 'POSTE'],
  [/CATSECT|^CS$|CATS|CATSECTION|^CAT$/, 'CATSEC'],
  [/DATEDENOMINATION|DATEDEDECISION|^DATE$/, 'DATE_NOMINATION'],
  [/DATEDECONFIRMATION/, 'DATE_CONFIRMATION'],
  [/DATEDEREUNION/, 'DATE_REUNION'],
  [/DATENAISS|DATEDENAISS|DATEDENAIS|DATEDENAISSANCE|DATENAIS/, 'DATE_NAISSANCE'],
  [/DATERECREUT|DATEDERECRUT|DATERECRUT|DATERECRUTEMENT|DATEDERECRUTEMENT/, 'DATE_RECRUTEMENT'],
  [/DATERETRAITE|DATEDERETRAITE|DATEMISEENRETRAITE|DATEDEMISEARETRAITE|DATEDEMISEENRETRAITE/, 'DATE_RETRAITE'],
  [/DATEDOCCUPATION|DATEDOCUPATION|DATEDEPRISEDESERVICE/, 'DATE_OCCUPATION'],
  [/^PROFIL$|^DIPLOME$|DIPLOMENIVEAU|TITRESOUDIPLOMES?|TITREOUDIPLOMES?|TITRESDIPLOMES|NIVEAUDIPLOME/, 'DIPLOME'],
  [/^GRADE$|^NIVEAU$/, 'GRADE'],
  [/REFERENCE|REFERENCES|^REF$|^REFDECISION$/, 'REFERENCE'],
  [/OBSERVATION|OBSEVATIONS|^OBS$|^REMARQUE$/, 'OBSERVATIONS'],
  [/SANCTION/, 'SANCTIONS'],
  [/^AGE$/, 'AGE'],
  [/DATEDEDEPART|DATEDUDEPART|DATEDEPART|DATEDUCONGE/, 'DATE_DEPART'],
  [/DATEDERETOUR|DATEDERRETOUR/, 'DATE_RETOUR'],
  [/CONGEACCORDE|CONGEACCORD/, 'JOURS'],
  [/^RELIQUATS?$/, 'RELIQUATS'],
  [/^DROITS?/, 'DROITS'],
  [/NOUVEAUXRELIQUATS,?|NOUVEAUXRELIQUAT/, 'NOUVEAUX_RELIQUATS'],
  [/^INTERIMAIRE$/, 'INTERIMAIRE'],
  [/^FONCTION$|^FONCTIONS$/, 'FONCTION_INTERIM'],
  [/TELEPHONE|NOTEL|NTELEPHONE|NUMTEL/, 'TELEPHONE'],
  [/^DECISION$/, 'DECISION'],
  [/DATEDEFIN|DATEDEFINDELA1ERE|FINPREMIEREPERIODE|FIN1ERE/, 'FIN_INTERIM_1'],
  [/DATEDEFINDELA2EME|FINDEUXIEMEPERIODE|FIN2EME/, 'FIN_INTERIM_2'],
  [/DUREEDELAPERIODE|DUREEPERIODE|DUREE/, 'DUREE_INTERIM'],
  [/SITUATION/, 'SITUATION'],
  [/NOMBREDECANDIDAT|^NBR$|^NOMBRE$/, 'NB_CANDIDATS']
]

const ALIAS_AR: Alias[] = [
  // « رمز الولاية » contient « الولاية » : tester le code avant la structure.
  [/رقمالولايه|رمزالولايه/, 'CODE'],
  [/الوكاله|الهيئه|الولايه/, 'STRUCTURE'],
  [/اللقبوالاسم|الاسمواللقب|الاسم/, 'NOM_COMPLET'],
  [/تاريخالميلاد/, 'DATE_NAISSANCE'],
  [/تاريخالتوظيف/, 'DATE_RECRUTEMENT'],
  [/تاريخالتعيين|تاريخالقرار/, 'DATE_NOMINATION'],
  [/الرتبه/, 'CATSEC'],
  [/المنصبالعاليالمشغول|المنصب/, 'POSTE'],
  [/الشهاداتالمتحصلعليها|الشهادات|الشهاده/, 'DIPLOME'],
  [/ملاحظات/, 'OBSERVATIONS'],
  [/مرجعقرارالتعيين|مرجعالقرار/, 'REFERENCE']
]

/** Associe un libellé d'en-tête à un champ du modèle. */
export function champDepuisLibelle(libelle: string): Champ | null {
  const c = cleEntete(libelle)
  if (!c) return null
  const liste = /[\u0600-\u06FF]/.test(libelle) ? [...ALIAS_AR, ...ALIAS] : ALIAS
  for (const [re, champ] of liste) if (re.test(c)) return champ
  return null
}

function scoreEntete(lignes: string[][]): number[] {
  return lignes.map((cells) => {
    const champs = new Set<Champ>()
    for (const cellule of cells) {
      const ch = champDepuisLibelle(cellule)
      if (ch) champs.add(ch)
    }
    return champs.size
  })
}

/** Construit la table d'une feuille : en-tête + lignes de données. */
export function lireTable(ws: ExcelJS.Worksheet, ligneEnteteForcee?: number): TableFeuille | null {
  const maxCol = Math.min(ws.columnCount || 0, 40)
  const maxLig = Math.min(ws.rowCount || 0, 4000)
  const brutes: string[][] = []
  for (let r = 1; r <= maxLig; r++) {
    const row = ws.getRow(r)
    const cellules: string[] = []
    for (let c = 1; c <= maxCol; c++) cellules.push(texteCellule(row.getCell(c).value))
    brutes.push(cellules)
  }

  let entete = ligneEnteteForcee ?? 0
  if (!entete) {
    const scores = scoreEntete(brutes.slice(0, Math.min(20, brutes.length)))
    let meilleur = 0
    let ig = 0
    for (let i = 0; i < scores.length; i++) if (scores[i] > meilleur) { meilleur = scores[i]; ig = i }
    // En cas d'égalité, on retient le dernier en-tête répété (ligne 5 plutôt que 4).
    for (let i = ig + 1; i < scores.length; i++) if (scores[i] === meilleur && meilleur > 0) ig = i
    entete = meilleur >= 2 ? ig + 1 : 0
  }
  if (!entete || entete > brutes.length) return null

  const colonnes = new Map<Champ, number[]>()
  brutes[entete - 1].forEach((libelle, i) => {
    const ch = champDepuisLibelle(libelle)
    if (ch) colonnes.set(ch, [...(colonnes.get(ch) ?? []), i])
  })
  if (!colonnes.has('NOM_COMPLET') && !colonnes.has('NOM') && !colonnes.has('PRENOM') && !colonnes.has('STRUCTURE')) return null

  const lignes: LigneFeuille[] = []
  const cleEnt = brutes[entete - 1].map(cleEntete).join('|')
  let vides = 0
  for (let r = entete + 1; r <= brutes.length; r++) {
    const textes = brutes[r - 1]
    const row = ws.getRow(r)
    const valeurs = textes.map((_t, i) => row.getCell(i + 1).value)
    const nonVides = textes.filter(Boolean)
    if (!nonVides.length) {
      vides++
      if (vides >= 12) break
      continue
    }
    if (cleEntete(nonVides.join('|')) === cleEnt) continue
    // Titres de section fusionnés sur plusieurs colonnes : même texte répété,
    // par exemple « Directeurs au niveau des agences sans poste ».
    if (nonVides.length > 1 && new Set(nonVides).size === 1) continue
    // En-têtes répétés au milieu d'une feuille (nouvelle section) : au moins
    // deux libellés de colonne reconnus dans la ligne.
    if (nonVides.filter((v) => champDepuisLibelle(v)).length >= 2) continue
    if (/^(TOTAL|TOTAUX|SOUS TOTAL|GRAND TOTAL)/i.test(nonVides[0])) continue
    const aNom = (colonnes.get('NOM_COMPLET') ?? []).some((i) => textes[i]) ||
      (colonnes.get('NOM') ?? []).some((i) => textes[i]) ||
      (colonnes.get('PRENOM') ?? []).some((i) => textes[i])
    const aStructure = (colonnes.get('STRUCTURE') ?? []).some((i) => textes[i])
    if (!aNom && !aStructure) { vides++; if (vides >= 12) break; continue }
    if (/POSTE\s*VACANT|VACANT/i.test(textes.join(' '))) continue
    vides = 0
    lignes.push({ numero: r, valeurs, textes })
  }
  return { nom: ws.name, enteteLigne: entete, colonnes, lignes, brutes }
}

/** Première valeur non vide d'un champ. */
export function valeur(table: TableFeuille, ligne: LigneFeuille, champ: Champ): string {
  const idx = table.colonnes.get(champ) ?? []
  for (const i of idx) {
    const t = ligne.textes[i] ?? ''
    if (t && !/^\/?$/.test(t)) return t
  }
  return ''
}

/** Toutes les valeurs d'un champ, concaténées (cas des colonnes REFERENCE éclatées). */
export function valeurs(table: TableFeuille, ligne: LigneFeuille, champ: Champ): string {
  const idx = table.colonnes.get(champ) ?? []
  return idx.map((i) => ligne.textes[i] ?? '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
}

export function lireClasseur(chemin: string): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook()
  return wb.xlsx.readFile(chemin).then(() => wb)
}
