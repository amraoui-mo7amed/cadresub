// Types partagés entre le processus principal et l'interface.

export type TypePoste = 'DIRECTEUR' | 'SOUS_DIRECTEUR' | 'CHARGE_ETUDES' | 'AUTRE'

export type Region = 'Nord' | 'Hauts-Plateaux' | 'Sud' | 'Établissement'

export interface Structure {
  id: number
  cle: string
  nom: string
  nomAr: string | null
  codeWilaya: string | null
  type: 'AGENCE' | 'ETABLISSEMENT'
  region: Region
}

export interface Affectation {
  structureId: number | null
  structureNom: string | null
  poste: string | null
  posteCode: string | null
  domaine: string | null
  typePoste: TypePoste
  dateOccupation: string | null
  reference: string | null
  interimaire: boolean
  source: string
}

export interface Valeur<T = string> {
  valeur: T
  source: string
}

export interface Cadre {
  id: number
  cle: string
  nom: string
  prenom: string
  nomComplet: string
  nomAr: string | null
  sexe: 'M' | 'F' | null
  dateNaissance: string | null
  dateRecrutement: string | null
  dateRetraite: string | null
  diplome: string | null
  catSec: string | null
  numero: string | null
  grade: string | null
  age: string | null
  agenceOrigine: string | null
  telephone: string | null
  dateConfirmation: string | null
  sanctions: string | null
  /** « Dernier poste occupé » du fichier (historique). */
  postePrecedent: string | null
  boite: string | null
  observations: string | null
  notes: string | null
  enPoste: boolean
  affectation: Affectation | null
  sources: string[]
  nbConflits: number
  modifieManuellement: boolean
}

export type TypeEvenement = 'NOMINATION' | 'CONFIRMATION' | 'INTERIM'

export interface Evenement {
  id: number
  cadreId: number
  type: TypeEvenement
  niveau: 'DIRECTEUR' | 'SOUS_DIRECTEUR'
  date: string | null
  annee: number | null
  structureId: number | null
  structureNom: string | null
  poste: string | null
  domaine: string | null
  catSec: string | null
  motif: string | null
  decision: string | null
  dateReunion: string | null
  nbCandidats: number | null
  finInterim1: string | null
  finInterim2: string | null
  dureeInterim: string | null
  situation: string | null
  observations: string | null
  source: string
}

export interface Conge {
  id: number
  cadreId: number
  structureId: number | null
  structureNom: string | null
  exercice: string | null
  dateDepart: string | null
  dateRetour: string | null
  joursAccordes: number | null
  reliquats: number | null
  droits: number | null
  nouveauxReliquats: number | null
  interimaire: string | null
  interimaireFonction: string | null
  telephone: string | null
  observations: string | null
  source: string
}

export interface Conflit {
  id: number
  cadreId: number
  champ: string
  valeurs: Valeur[]
  retenue: string
  resolu: boolean
}

export interface SourceFichier {
  id: number
  fichier: string
  feuille: string
  nature: string
  lignes: number
  rang: number
  ignoree: boolean
  remarque: string | null
}

export interface Jeu {
  cadres: Cadre[]
  structures: Structure[]
  evenements: Evenement[]
  conges: Conge[]
  conflits: Conflit[]
  sources: SourceFichier[]
  meta: { importeLe: string | null; dossier: string | null; ageRetraite: number }
}

export interface RapportImport {
  ok: boolean
  message: string
  fichiersLus: number
  fichiersEnErreur: { fichier: string; erreur: string }[]
  cadres: number
  evenements: number
  conges: number
  conflits: number
  dureeMs: number
}

export interface ColonneExport {
  titre: string
  cle: string
  largeur?: number
}

export interface ModificationCadre {
  id: number
  champs: Partial<
    Pick<
      Cadre,
      | 'nom'
      | 'prenom'
      | 'nomAr'
      | 'sexe'
      | 'dateNaissance'
      | 'dateRecrutement'
      | 'dateRetraite'
      | 'diplome'
      | 'catSec'
      | 'numero'
      | 'grade'
      | 'age'
      | 'agenceOrigine'
      | 'telephone'
      | 'dateConfirmation'
      | 'sanctions'
      | 'postePrecedent'
      | 'boite'
      | 'observations'
      | 'notes'
      | 'enPoste'
    >
  > & { affectation?: Partial<Affectation> }
}

export interface SourceActive {
  nom: string
  inclus: boolean
}

export interface CadresubApi {
  chargerJeu: () => Promise<Jeu>
  choisirDossier: () => Promise<string | null>
  importer: (dossier: string) => Promise<RapportImport>
  dossierParDefaut: () => Promise<string | null>
  exporterExcel: (
    nomFichier: string,
    titre: string,
    colonnes: ColonneExport[],
    lignes: Record<string, unknown>[]
  ) => Promise<string | null>
  modifierCadre: (m: ModificationCadre) => Promise<Jeu>
  supprimerCadre: (id: number) => Promise<Jeu>
  restaurerBase: () => Promise<RapportImport>
  resoudreConflit: (id: number, valeur: string) => Promise<Jeu>
  definirAgeRetraite: (age: number) => Promise<Jeu>
  sauvegarder: () => Promise<string | null>
  sources: () => Promise<{ dossier: string | null; fichiers: SourceActive[] }>
  definirSources: (exclues: string[]) => Promise<{ dossier: string | null; fichiers: SourceActive[] }>
}
