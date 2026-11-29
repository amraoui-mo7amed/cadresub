// Référentiels : wilayas, établissements, postes, et fonctions de normalisation.
import type { Region, TypePoste } from '@shared/types'

export interface Wilaya {
  code: string
  nom: string
  nomAr: string
  region: Region
  alias: string[]
}

const SUD = new Set(['01', '03', '07', '08', '11', '30', '33', '37', '39', '47', '49', '50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '61', '69'])
const HAUTS = new Set(['04', '05', '12', '14', '17', '19', '20', '28', '32', '34', '38', '40', '41', '43', '45', '60', '62', '64', '65', '66', '68'])

const BRUT: [string, string, string, string[]][] = [
  ['01', 'Adrar', 'أدرار', []],
  ['02', 'Chlef', 'الشلف', []],
  ['03', 'Laghouat', 'الأغواط', []],
  ['04', 'Oum El Bouaghi', 'أم البواقي', ['OUMELBOIGHI', 'OEB']],
  ['05', 'Batna', 'باتنة', []],
  ['06', 'Béjaïa', 'بجاية', []],
  ['07', 'Biskra', 'بسكرة', []],
  ['08', 'Béchar', 'بشار', []],
  ['09', 'Blida', 'البليدة', []],
  ['10', 'Bouira', 'البويرة', []],
  ['11', 'Tamanrasset', 'تمنراست', ['TMANRASSET', 'TAMENRASSET']],
  ['12', 'Tébessa', 'تبسة', ['TEBEESA']],
  ['13', 'Tlemcen', 'تلمسان', []],
  ['14', 'Tiaret', 'تيارت', []],
  ['15', 'Tizi Ouzou', 'تيزي وزو', []],
  ['16', 'Alger', 'الجزائر', []],
  ['17', 'Djelfa', 'الجلفة', []],
  ['18', 'Jijel', 'جيجل', []],
  ['19', 'Sétif', 'سطيف', []],
  ['20', 'Saïda', 'سعيدة', []],
  ['21', 'Skikda', 'سكيكدة', []],
  ['22', 'Sidi Bel Abbès', 'سيدي بلعباس', ['SIDIBELABES', 'SBA']],
  ['23', 'Annaba', 'عنابة', []],
  ['24', 'Guelma', 'قالمة', []],
  ['25', 'Constantine', 'قسنطينة', []],
  ['26', 'Médéa', 'المدية', []],
  ['27', 'Mostaganem', 'مستغانم', []],
  ['28', "M'Sila", 'المسيلة', []],
  ['29', 'Mascara', 'معسكر', []],
  ['30', 'Ouargla', 'ورقلة', []],
  ['31', 'Oran', 'وهران', []],
  ['32', 'El Bayadh', 'البيض', []],
  ['33', 'Illizi', 'إليزي', ['ILIZI']],
  ['34', 'Bordj Bou Arréridj', 'برج بوعريريج', ['BORDBOUARRERIDJ', 'BBA']],
  ['35', 'Boumerdès', 'بومرداس', []],
  ['36', 'El Tarf', 'الطارف', []],
  ['37', 'Tindouf', 'تندوف', []],
  ['38', 'Tissemsilt', 'تيسمسيلت', []],
  ['39', 'El Oued', 'الوادي', []],
  ['40', 'Khenchela', 'خنشلة', []],
  ['41', 'Souk Ahras', 'سوق أهراس', []],
  ['42', 'Tipaza', 'تيبازة', ['TIPASA']],
  ['43', 'Mila', 'ميلة', []],
  ['44', 'Aïn Defla', 'عين الدفلى', []],
  ['45', 'Naâma', 'النعامة', []],
  ['46', 'Aïn Témouchent', 'عين تموشنت', []],
  ['47', 'Ghardaïa', 'غرداية', []],
  ['48', 'Relizane', 'غليزان', []],
  ['49', 'Timimoun', 'تيميمون', ['TIMIMOUNE']],
  ['50', 'Bordj Badji Mokhtar', 'برج باجي مختار', ['BBM']],
  ['51', 'Ouled Djellal', 'أولاد جلال', []],
  ['52', 'Béni Abbès', 'بني عباس', []],
  ['53', 'In Salah', 'عين صالح', ['AINSALAH']],
  ['54', 'In Guezzam', 'عين قزام', ['AINGUEZZAM']],
  ['55', 'Touggourt', 'تقرت', []],
  ['56', 'Djanet', 'جانت', []],
  ['57', "El M'Ghair", 'المغير', ['ELMEGHAIER', 'ELMEGHAIR', 'ELMGHAIER']],
  ['58', 'El Meniaa', 'المنيعة', ['ELMENEA', 'ELMENIA']],
  // 11 nouvelles wilayas (loi 26-06 / décret 26-206), codes 59 à 69.
  ['59', 'Aflou', 'أفلو', ['AFLOU']],
  ['60', 'Barika', 'بريكة', ['BARIKA', 'BRIKA']],
  ['61', 'El Kantara', 'القنطرة', ['ELKANTARA', 'ELKENTARA', 'KANTARA', 'KENTARA']],
  ['62', 'Bir El Ater', 'بئر العاتر', ['BIRELATER', 'BIRATER']],
  ['63', 'El Aricha', 'العريشة', ['ELARICHA', 'ALARICHA', 'ARICHA']],
  ['64', 'Ksar Chellala', 'قصر الشلالة', ['KSARCHELLALA', 'KASRCHELLALA', 'KASRECHELALA']],
  ['65', 'Aïn Ouessara', 'عين وسارة', ['AINOUASSARA', 'AINOUESSARA', 'AINOUSSARA']],
  ['66', 'Messaad', 'مسعد', ['MESSAD', 'MESSAAD']],
  ['67', 'Ksar El Boukhari', 'قصر البخاري', ['KSARELBOUKHARI', 'KASRELBOUKHARI', 'KASELBOUKHARI']],
  ['68', 'Bou Saâda', 'بوسعادة', ['BOUSAADA', 'BOUSSAADA', 'BOUSAIDA']],
  ['69', 'El Abiodh Sidi Cheikh', 'الأبيض سيدي الشيخ', ['ELABIODHSIDICHEIKH', 'ELABIODSIDICHEIKH']]
]

/** Lettres majuscules sans accents ni séparateurs. */
export function cleLettres(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

export function cleArabe(s: string): string {
  return s
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A]/g, '')
}

export const WILAYAS: Wilaya[] = BRUT.map(([code, nom, nomAr, alias]) => ({
  code,
  nom,
  nomAr,
  region: SUD.has(code) ? 'Sud' : HAUTS.has(code) ? 'Hauts-Plateaux' : 'Nord',
  alias: [cleLettres(nom), ...alias]
}))

const PAR_CODE = new Map(WILAYAS.map((w) => [w.code, w]))
const PAR_ALIAS = new Map<string, Wilaya>()
for (const w of WILAYAS) for (const a of w.alias) PAR_ALIAS.set(a, w)
const PAR_ARABE = new Map(WILAYAS.map((w) => [cleArabe(w.nomAr), w]))
PAR_ARABE.set(cleArabe('إيليزي'), PAR_CODE.get('33')!)
PAR_ARABE.set(cleArabe('تمنغست'), PAR_CODE.get('11')!)

export function wilayaParCode(code: string | null | undefined): Wilaya | undefined {
  if (!code) return undefined
  const c = String(code).trim()
  if (!/^\d{1,2}$/.test(c)) return undefined
  return PAR_CODE.get(c.padStart(2, '0'))
}

/** Établissements connus (clé lettres → libellé). */
const ETABLISSEMENTS: [RegExp, string][] = [
  [/MESSERGHINE/, 'Clinique de Messerghine'],
  [/^CMCI$|^CMCI|CLINIQUEMEDICOCHIRURGICALE/, 'CMCI'],
  [/IMPRIMERIE/, 'Imprimerie de Constantine'],
  [/MELBOU/, 'Complexe de Melbou'],
  [/FONCTIONNAIRE/, 'Agence CNAS des Fonctionnaires'],
  [/^AAF$/, 'A.A.F'],
  [/CENTREFAMILIAL/, 'Centre familial'],
  [/CRECHE/, 'Crèche'],
  [/^DG$|DIRECTIONGENERALE/, 'Direction générale']
]
const MOTS_ETAB = /IMPRIMERIE|CLINIQUE|CENTRE|CMCI|COMPLEXE|CRECHE|FONCTIONNAIRE|MESSERGHINE|MELBOU|CNAC|ECOLE|DIRECTION/

export interface StructureResolue {
  cle: string
  nom: string
  nomAr: string | null
  codeWilaya: string | null
  type: 'AGENCE' | 'ETABLISSEMENT'
  region: Region
}

function depuisWilaya(w: Wilaya): StructureResolue {
  return { cle: 'W' + w.code, nom: w.nom, nomAr: w.nomAr, codeWilaya: w.code, type: 'AGENCE', region: w.region }
}

function titre(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s'-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase())
}

/** Résout un libellé d'agence / d'établissement (français ou arabe) vers une structure. */
export function resoudreStructure(libelle: string | null | undefined, code?: string | null): StructureResolue | null {
  const brut = (libelle ?? '').toString().trim()
  if (brut && /[\u0600-\u06FF]/.test(brut)) {
    const w = PAR_ARABE.get(cleArabe(brut))
    if (w) return depuisWilaya(w)
    for (const [k, w2] of PAR_ARABE) if (cleArabe(brut).includes(k)) return depuisWilaya(w2)
    return { cle: 'A' + cleArabe(brut), nom: brut, nomAr: brut, codeWilaya: null, type: 'ETABLISSEMENT', region: 'Établissement' }
  }
  const k = cleLettres(brut)
  if (!k || k === '/') {
    const w = wilayaParCode(code)
    return w ? depuisWilaya(w) : null
  }
  const exact = PAR_ALIAS.get(k)
  if (exact) return depuisWilaya(exact)
  if (MOTS_ETAB.test(k)) {
    for (const [re, nom] of ETABLISSEMENTS) if (re.test(k)) return etab(nom)
    return etab(titre(brut))
  }
  for (const [re, nom] of ETABLISSEMENTS) if (re.test(k)) return etab(nom)
  // « AGENCE DE X », « CNAS X », « X AGENCE 1ERE CAT » …
  const nettoye = k.replace(/^(AGENCE|AGENCES|CNAS|WILAYA|DE|D)+/, '').replace(/AGENCE.*$/, '')
  const w2 = PAR_ALIAS.get(nettoye)
  if (w2) return depuisWilaya(w2)
  let meilleur: Wilaya | undefined
  let lg = 0
  for (const [a, w] of PAR_ALIAS) if (a.length >= 4 && k.includes(a) && a.length > lg) { meilleur = w; lg = a.length }
  if (meilleur) return depuisWilaya(meilleur)
  return etab(titre(brut), true)
}

function etab(nom: string, nouvelleAgence = false): StructureResolue {
  return {
    cle: 'E' + cleLettres(nom),
    nom,
    nomAr: null,
    codeWilaya: null,
    type: nouvelleAgence ? 'AGENCE' : 'ETABLISSEMENT',
    region: nouvelleAgence ? 'Hauts-Plateaux' : 'Établissement'
  }
}

// ---------------------------------------------------------------- Postes

export const DOMAINES: Record<string, string> = {
  DIR: 'Direction',
  RH: 'Ressources humaines & moyens',
  PREST: 'Prestations',
  CM: 'Contrôle médical',
  RCR: 'Recouvrement & contentieux',
  OF: 'Opérations financières',
  MSI: "Systèmes d'information",
  ASS: 'Action sanitaire & sociale',
  CES: "Chargé d'études et de synthèse",
  AUTRE: 'Autre'
}

const CODES_SD: Record<string, string> = {
  SDAG: 'RH', SDRH: 'RH', SDRHMMAP: 'RH', SDGRHMMAP: 'RH', SDRHHMAP: 'RH', SDRHMMRAP: 'RH', SDGRH: 'RH', SDA: 'RH',
  SDP: 'PREST', SDPS: 'PREST',
  SDCM: 'CM',
  SDR: 'RCR', SDRCR: 'RCR', SDRC: 'RCR',
  SDF: 'OF', SDFR: 'OF', SDOF: 'OF', SDFC: 'OF',
  SDI: 'MSI', SDMSI: 'MSI', SDSI: 'MSI',
  SDASS: 'ASS', SDAS: 'ASS'
}

export interface PosteNormalise {
  libelle: string
  code: string | null
  domaine: string
  type: TypePoste
}

export function normaliserPoste(brut: string | null | undefined, defaut?: TypePoste): PosteNormalise | null {
  const s = (brut ?? '').toString().replace(/\s+/g, ' ').trim()
  if (!s || s === '/') {
    if (defaut === 'DIRECTEUR') return { libelle: 'Directeur', code: 'DIR', domaine: DOMAINES.DIR, type: 'DIRECTEUR' }
    return null
  }
  const k = cleLettres(s)
  const ar = /[\u0600-\u06FF]/.test(s)
  if (ar) {
    if (s.includes('مدير فرعي') || s.includes('مديرة فرعية')) {
      const d = s.includes('الموارد البشرية') ? 'RH'
        : s.includes('الأداءات') ? 'PREST'
        : s.includes('الرقابة الطبية') ? 'CM'
        : s.includes('التحصيل') ? 'RCR'
        : s.includes('المالية') ? 'OF'
        : s.includes('الإعلام') || s.includes('أنظمة') ? 'MSI'
        : s.includes('الصحي') ? 'ASS' : 'AUTRE'
      return { libelle: s, code: null, domaine: DOMAINES[d], type: 'SOUS_DIRECTEUR' }
    }
    if (s.includes('مدير') || s.includes('مكلف بتسيير')) return { libelle: s, code: 'DIR', domaine: DOMAINES.DIR, type: 'DIRECTEUR' }
    return { libelle: s, code: null, domaine: DOMAINES.AUTRE, type: defaut ?? 'AUTRE' }
  }
  // Codes : SDAG, S/ D . A . S . S, SDRHMMAP …
  const code = k.startsWith('SD') ? k : null
  if (code && CODES_SD[code]) return { libelle: code, code, domaine: DOMAINES[CODES_SD[code]], type: 'SOUS_DIRECTEUR' }
  if (k.startsWith('SOUSDIR') || k.startsWith('SOUSDIRECTRICE') || code) {
    const d = /RESSOURCESHUMAINES|ADMINISTRATION|MOYENS|RH/.test(k) ? 'RH'
      : /PRESTATION/.test(k) ? 'PREST'
      : /CONTROLEMED|CM$/.test(k) ? 'CM'
      : /RECOUVREMENT|CONTENTIEUX|RCR/.test(k) ? 'RCR'
      : /FINANC|OF$/.test(k) ? 'OF'
      : /INFORMATI|SYSTEME|MSI/.test(k) ? 'MSI'
      : /SANITAIRE|ASS$/.test(k) ? 'ASS' : 'AUTRE'
    return { libelle: code ?? s, code, domaine: DOMAINES[d], type: 'SOUS_DIRECTEUR' }
  }
  if (/CHARGEDETUDES|^CES/.test(k)) return { libelle: s, code: 'CES', domaine: DOMAINES.CES, type: 'CHARGE_ETUDES' }
  if (/DIRECT(EUR|RICE)/.test(k) && !/CRECHE/.test(k)) return { libelle: s, code: 'DIR', domaine: DOMAINES.DIR, type: 'DIRECTEUR' }
  return { libelle: s, code: null, domaine: DOMAINES.AUTRE, type: defaut ?? 'AUTRE' }
}

// ---------------------------------------------------------------- Valeurs

export function versIsoDate(v: unknown): string | null {
  if (v == null) return null
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return null
    const y = v.getUTCFullYear()
    if (y < 1930 || y > 2070) return null
    return `${y}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`
  }
  if (typeof v === 'number') {
    if (v > 10000 && v < 70000) return versIsoDate(new Date(Math.round((v - 25569) * 86400000)))
    return null
  }
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (m) {
    let y = +m[3]
    if (y < 100) y += y > 50 ? 1900 : 2000
    return valide(y, +m[2], +m[1])
  }
  m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/)
  if (m) return valide(+m[1], +m[2], +m[3])
  return null
}

function valide(y: number, mo: number, d: number): string | null {
  if (y < 1930 || y > 2070 || mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function isoVersFr(iso: string | null): string {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function versNombre(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return isFinite(v) ? v : null
  const n = parseFloat(String(v).replace(',', '.').replace(/[^\d.-]/g, ''))
  return isFinite(n) ? n : null
}

/** « 19/5 » → « 19/05 », « 01/19 » (inversé en arabe) → « 19/01 ». */
export function normaliserCatSec(v: unknown): string | null {
  if (v == null) return null
  if (v instanceof Date) return null
  const m = String(v).trim().match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/)
  if (!m) return null
  let a = +m[1]
  let b = +m[2]
  if (a < 13 && b >= 13) [a, b] = [b, a]
  if (a < 10 || a > 25) return null
  return `${a}/${String(b).padStart(2, '0')}`
}

/** Sépare « BEN ABDELMOULA Lakhdar » en nom / prénom (mots en majuscules = nom). */
export function separerNom(complet: string): { nom: string; prenom: string } {
  const mots = complet.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const nom: string[] = []
  let i = 0
  while (i < mots.length && mots[i] === mots[i].toUpperCase() && /\p{L}/u.test(mots[i])) nom.push(mots[i++])
  if (nom.length === 0 && mots.length) nom.push(mots[i++])
  if (i === mots.length && nom.length > 1) return { nom: nom.slice(0, -1).join(' '), prenom: nom[nom.length - 1] }
  return { nom: nom.join(' '), prenom: mots.slice(i).join(' ') }
}

export function cleNom(nom: string, prenom: string): string {
  // Les classeurs répètent parfois le prénom dans la colonne "nom"
  // (ex. "BOUAFFAR Noureddine Noureddine") : on ignore les doublons de mots.
  const mots = `${nom} ${prenom}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
  return [...new Set(mots)].join('')
}

export function similarite(a: string, b: string): number {
  if (a === b) return 1
  const la = a.length
  const lb = b.length
  if (!la || !lb) return 0
  let prev = Array.from({ length: lb + 1 }, (_, j) => j)
  for (let i = 1; i <= la; i++) {
    const cur = [i]
    for (let j = 1; j <= lb; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return 1 - prev[lb] / Math.max(la, lb)
}

export function texteNormalise(s: string | null | undefined): string {
  return cleLettres(s ?? '')
}
