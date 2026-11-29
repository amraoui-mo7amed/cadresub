// Règles par fichier / feuille : nature des données et rang de priorité.
// Rang élevé = source plus récente / plus fiable pour les valeurs d'identité et l'affectation.
import { cleLettres } from './referentiel'

export type Nature =
  | 'NOMINATION_SD'
  | 'INTERIM_SD'
  | 'NOMINATION_DIR'
  | 'CONFIRMATION_SD'
  | 'EFFECTIF_DIR'
  | 'EFFECTIF_SD'
  | 'EFFECTIF_MIXTE'
  | 'EFFECTIF_AR'
  | 'CES'
  | 'CONGE'
  | 'REFERENCE'
  | 'IGNOREE'

export const LIBELLES_NATURE: Record<Nature, string> = {
  NOMINATION_SD: 'Nominations sous-directeurs',
  INTERIM_SD: 'Intérims sous-directeurs',
  NOMINATION_DIR: 'Nominations directeurs',
  CONFIRMATION_SD: 'Confirmations',
  EFFECTIF_DIR: 'Effectif directeurs',
  EFFECTIF_SD: 'Effectif sous-directeurs',
  EFFECTIF_MIXTE: 'Effectif directeurs + sous-directeurs',
  EFFECTIF_AR: 'Liste en arabe',
  CES: "Chargés d'études / cadres sans poste",
  CONGE: 'Congés annuels',
  REFERENCE: 'Référentiel agences',
  IGNOREE: 'Ignorée'
}

export interface RegleFeuille {
  nature: Nature
  rang: number
  remarque?: string
  interim?: boolean
}

type Regle = { fichier: RegExp; feuille?: RegExp; regle: RegleFeuille }

// Les noms de fichiers sont comparés après cleLettres() (majuscules, sans accents ni espaces).
const REGLES: Regle[] = [
  // --- Bilans
  { fichier: /^BILANDESNOMINATIONSXLSX$/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Doublon de la feuille 2026' } },
  { fichier: /^BILANDESNOMINATIONSXLSX$/, feuille: /^INTERIM$/, regle: { nature: 'INTERIM_SD', rang: 40 } },
  { fichier: /^BILANDESNOMINATIONSXLSX$/, regle: { nature: 'NOMINATION_SD', rang: 40 } },
  // Toutes les feuilles de ce classeur concernent des directeurs, y compris
  // 2012/2013 dont la colonne « Poste Concerné » contient des libellés S/D.
  { fichier: /^BILANDESNOMINATIONSDESDIRECTEURS/, regle: { nature: 'NOMINATION_DIR', rang: 40 } },
  { fichier: /^BILANDESCONFIRMATIONS/, regle: { nature: 'CONFIRMATION_SD', rang: 40 } },

  // --- Listes de directeurs (les plus récentes en premier)
  { fichier: /^LISTEDIERCTEURSDATENAISCATOCCUP2/, regle: { nature: 'EFFECTIF_DIR', rang: 100 } },
  { fichier: /^LISTEDIERCTEURS2XLSX$/, regle: { nature: 'EFFECTIF_DIR', rang: 99 } },
  { fichier: /^LISTEDIERCTEURSXLSX$/, regle: { nature: 'EFFECTIF_DIR', rang: 98 } },
  { fichier: /^LISTEDIERCTEURS3XLSX$/, regle: { nature: 'EFFECTIF_DIR', rang: 97 } },
  { fichier: /^DIRECTEURSDAGENCEACTUALISE/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^DIRECTEURSDAGENCEACTUALISE/, regle: { nature: 'EFFECTIF_DIR', rang: 88 } },
  { fichier: /^LISTENOMINATIVEDESDIRECTEURSDAGENCESETETABLISSEMENTSCNAS2/, regle: { nature: 'EFFECTIF_DIR', rang: 85 } },
  { fichier: /^LISTENOMINATIVEDESDIRECTEURSDAGENCES/, regle: { nature: 'EFFECTIF_DIR', rang: 84 } },
  { fichier: /^LISTEAVECAGE/, regle: { nature: 'EFFECTIF_DIR', rang: 83 } },
  { fichier: /^LISTENOMINATIVEENARABE/, regle: { nature: 'EFFECTIF_AR', rang: 70 } },
  { fichier: /^ETATDESDIRECTEURSENARABE/, regle: { nature: 'EFFECTIF_AR', rang: 70 } },

  // --- Classeurs « congés » (3 versions : la plus récente = DIRECTEURS EN CONGE)
  ...congeRegles(/^DIRECTEURSENCONGEXLSX$/, 90),
  ...congeRegles(/^DIRECTEURSENCONGE2XLSX$/, 89),
  ...congeRegles(/^ETATDESDIRECTEURSACTUELEMENTENCONGE/, 60),
  { fichier: /^ETATDESDIRECTEURSDAGENCESETETABLISSEMENTSCNASENCONGEANNUEL/, regle: { nature: 'CONGE', rang: 50 } },

  // --- Sous-directeurs
  { fichier: /^ETATGLOBALDESSOUSDIRECTEURS/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^ETATGLOBALDESSOUSDIRECTEURS/, regle: { nature: 'EFFECTIF_SD', rang: 82 } },
  { fichier: /^ETATGLOBALDESCHARGESDELAGESTION/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^ETATGLOBALDESCHARGESDELAGESTION/, regle: { nature: 'EFFECTIF_SD', rang: 81 } },
  { fichier: /^LISTENOMNATIVEDESDIRECTEURSETSOUSDIRECTEURS/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^LISTENOMNATIVEDESDIRECTEURSETSOUSDIRECTEURS/, regle: { nature: 'EFFECTIF_MIXTE', rang: 81 } },
  { fichier: /^LISTENOMNATIVEDESSOUSDIRECTEURS/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^LISTENOMNATIVEDESSOUSDIRECTEURS/, regle: { nature: 'EFFECTIF_SD', rang: 80 } },
  { fichier: /^ETATDESDIRECTEURSETSOUSDIRECTEUR/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^ETATDESDIRECTEURSETSOUSDIRECTEUR/, regle: { nature: 'EFFECTIF_MIXTE', rang: 80 } },
  { fichier: /^ETATDESSOUSDIRECTEUR/, feuille: /^FEUIL1$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  // Toutes les lignes de ce classeur sont des sous-directeurs, y compris
  // celles dont la cellule « POSTE » contient « DIRECTEUR ».
  { fichier: /^ETATDESSOUSDIRECTEUR/, regle: { nature: 'EFFECTIF_SD', rang: 79 } },
  { fichier: /^ETATDESCHARGESDELAGESTIONAUNIVEAUDESAGENCES/, feuille: /^FEUIL3$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille vide' } },
  { fichier: /^ETATDESCHARGESDELAGESTIONAUNIVEAUDESAGENCES/, regle: { nature: 'EFFECTIF_SD', rang: 86, interim: true } },
  { fichier: /^DRH/, regle: { nature: 'EFFECTIF_SD', rang: 70 } },
  { fichier: /^ETATACTUELLEDESSOUSDIRECTEUR/, feuille: /^FEUIL2$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille sans en-tête (Constantine), données déjà présentes ailleurs' } },
  { fichier: /^ETATACTUELLEDESSOUSDIRECTEUR/, feuille: /^FEUIL3$/, regle: { nature: 'EFFECTIF_SD', rang: 25, remarque: 'État des postes vacants (ancien)' } },
  { fichier: /^ETATACTUELLEDESSOUSDIRECTEUR/, regle: { nature: 'EFFECTIF_SD', rang: 30, remarque: 'Ancien état (historique)' } },
  { fichier: /^\u0627/, regle: { nature: 'EFFECTIF_AR', rang: 70 } },

  // --- Chargés d'études et nouvelles wilayas
  // Feuilles exclues sur demande : nominations historiques / sans poste courant.
  { fichier: /^ETATDESONZESWILAYASCREES/, feuille: /^2005$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille 20-05 exclue' } },
  { fichier: /^ETATDESONZESWILAYASCREES/, feuille: /^DIRECTEURSSANSPOSTE$/, regle: { nature: 'IGNOREE', rang: 0, remarque: 'Feuille DIRECTEURS SANS POSTE exclue' } },
  { fichier: /^ETATDESONZEWILAYASCREES|^ETATDESONZESWILAYASCREES1XLSX$/, feuille: /11WILAYAS/, regle: { nature: 'EFFECTIF_DIR', rang: 86 } },
  { fichier: /^ETATDESONZESWILAYASCREES1XLSX$/, regle: { nature: 'CES', rang: 74 } },
  { fichier: /^ETATDESONZESWILAYASCREES/, feuille: /11WILAYAS/, regle: { nature: 'EFFECTIF_DIR', rang: 87 } },
  { fichier: /^ETATDESONZESWILAYASCREES/, regle: { nature: 'CES', rang: 75 } },

  { fichier: /^LISTEDESAGENCES/, regle: { nature: 'REFERENCE', rang: 0 } }
]

function congeRegles(fichier: RegExp, rang: number): Regle[] {
  return [
    { fichier, feuille: /^TABLEAUGENERAL$/, regle: { nature: 'EFFECTIF_DIR', rang } },
    { fichier, feuille: /ARABE/, regle: { nature: 'EFFECTIF_AR', rang } },
    { fichier, regle: { nature: 'CONGE', rang } }
  ]
}

export function regleFeuille(fichier: string, feuille: string): RegleFeuille {
  const f = /[\u0600-\u06FF]/.test(fichier) ? fichier.trim() : cleLettres(fichier)
  const s = cleLettres(feuille)
  for (const r of REGLES) {
    if (r.fichier.test(f) && (!r.feuille || r.feuille.test(s))) return r.regle
  }
  // Fichier inconnu : détection automatique, traité comme un effectif générique.
  return { nature: 'EFFECTIF_MIXTE', rang: 50, remarque: 'Fichier non référencé : détection automatique' }
}
