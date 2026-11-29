import { useEffect, useMemo, useRef, useState } from 'react'
import type { Cadre, Jeu, RapportImport, SourceActive } from '@shared/types'

const CHEMINS: Record<string, React.ReactNode> = {
  recherche: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>,
  telecharger: <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M4 19h16" /></>,
  sauvegarder: <><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>,
  restaurer: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></>,
  importer: <><path d="M12 16V4m-5 5 5-5 5 5" /><path d="M4 20h16" /></>,
  utilisateurs: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3 2.7-5 6-5s6 2 6 5" /><path d="M16 5a3 3 0 0 1 0 6M18 20c0-2-.8-3.5-2.5-4.5" /></>,
  batiment: <><path d="M4 21V5l8-3v19M12 9h8v12M4 21h16" /><path d="M7 8h2M7 12h2M15 13h2M15 17h2" /></>,
  horloge: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  valide: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  chevron: <path d="m9 6 6 6-6 6" />,
  crayon: <><path d="m4 20 4-1L19 8l-3-3L5 16z" /><path d="m14 6 3 3" /></>,
  corbeille: <><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" /><path d="M10 11v6M14 11v6" /></>,
  fermer: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12 4 4 10-10" />,
  annuler: <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>,
  fichier: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4M9 13h6M9 17h6" /></>,
  bouclier: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  chargement: <path d="M12 3a9 9 0 1 1-9 9" />
}

function Picto({
  nom, taille = 16, className
}: {
  nom: keyof typeof CHEMINS
  taille?: number
  className?: string
}): React.JSX.Element {
  return (
    <svg
      width={taille} height={taille} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.9} strokeLinecap="round"
      strokeLinejoin="round" className={className} aria-hidden="true"
    >
      {CHEMINS[nom]}
    </svg>
  )
}

type Filtre = 'TOUS' | 'DIRECTEUR' | 'SOUS_DIRECTEUR' | 'CES'

const FILTRES: { cle: Filtre; libelle: string }[] = [
  { cle: 'TOUS', libelle: 'Tous' },
  { cle: 'DIRECTEUR', libelle: 'Directeurs' },
  { cle: 'SOUS_DIRECTEUR', libelle: 'Sous-directeurs' },
  { cle: 'CES', libelle: 'CES' }
]

// Le filtre CES et la statistique comptent les mêmes fiches : seulement les
// postes littéralement écrits comme CES / chargé(e) d'études.
// Aucun filtre « Assistants » : les autres fiches restent dans « Tous ».
function estCES(c: Cadre): boolean {
  const p = (c.affectation?.poste ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/['’]/g, '')
  return /\bCES\b|CHARGE[E]?\s*DETUDES/.test(p)
}

interface ChampForm {
  cle: string
  libelle: string
  type: 'text' | 'date' | 'select' | 'textarea'
  options?: string[]
  groupe: 'identite' | 'affectation'
}

const CHAMPS_FORM: ChampForm[] = [
  { cle: 'nom', libelle: 'Nom', type: 'text', groupe: 'identite' },
  { cle: 'prenom', libelle: 'Prénom', type: 'text', groupe: 'identite' },
  { cle: 'nomAr', libelle: 'Nom (arabe)', type: 'text', groupe: 'identite' },
  { cle: 'sexe', libelle: 'Sexe', type: 'select', options: ['', 'M', 'F'], groupe: 'identite' },
  { cle: 'dateNaissance', libelle: 'Date de naissance', type: 'date', groupe: 'identite' },
  { cle: 'dateRecrutement', libelle: 'Date de recrutement', type: 'date', groupe: 'identite' },
  { cle: 'dateRetraite', libelle: 'Date de retraite', type: 'date', groupe: 'identite' },
  { cle: 'catSec', libelle: 'Cat / Sect', type: 'text', groupe: 'identite' },
  { cle: 'numero', libelle: 'N° (source)', type: 'text', groupe: 'identite' },
  { cle: 'boite', libelle: 'N° boîte', type: 'text', groupe: 'identite' },
  { cle: 'grade', libelle: 'Grade', type: 'text', groupe: 'identite' },
  { cle: 'age', libelle: 'Âge', type: 'text', groupe: 'identite' },
  { cle: 'agenceOrigine', libelle: "Agence d'origine", type: 'text', groupe: 'identite' },
  { cle: 'postePrecedent', libelle: 'Dernier poste occupé', type: 'text', groupe: 'identite' },
  { cle: 'diplome', libelle: 'Diplôme', type: 'text', groupe: 'identite' },
  { cle: 'telephone', libelle: 'Téléphone', type: 'text', groupe: 'identite' },
  { cle: 'dateConfirmation', libelle: 'Confirmation', type: 'date', groupe: 'identite' },
  { cle: 'sanctions', libelle: 'Sanctions', type: 'text', groupe: 'identite' },
  { cle: 'observations', libelle: 'Observations', type: 'textarea', groupe: 'identite' },
  { cle: 'notes', libelle: 'Notes', type: 'textarea', groupe: 'identite' },
  { cle: 'poste', libelle: 'Poste', type: 'text', groupe: 'affectation' },
  { cle: 'structureNom', libelle: 'Structure', type: 'text', groupe: 'affectation' },
  { cle: 'reference', libelle: 'Référence', type: 'text', groupe: 'affectation' },
  { cle: 'enPoste', libelle: 'En poste', type: 'select', options: ['true', 'false'], groupe: 'affectation' }
]

function formatDate(s: string | null): string {
  if (!s) return '—'
  const [annee, mois, jour] = s.split('-')
  return `${jour}/${mois}/${annee}`
}

function initiales(c: Cadre): string {
  const source = c.nom || c.nomAr || c.nomComplet || '?'
  const mots = source.split(/\s+/).filter(Boolean)
  return ((mots[0]?.[0] ?? '?') + (mots[1]?.[0] ?? '')).toUpperCase()
}

function formulaire(c: Cadre): Record<string, string> {
  return {
    nom: c.nom, prenom: c.prenom, nomAr: c.nomAr ?? '', sexe: c.sexe ?? '',
    dateNaissance: c.dateNaissance ?? '', dateRecrutement: c.dateRecrutement ?? '',
    dateRetraite: c.dateRetraite ?? '', catSec: c.catSec ?? '', diplome: c.diplome ?? '',
    numero: c.numero ?? '', boite: c.boite ?? '', grade: c.grade ?? '', age: c.age ?? '',
    agenceOrigine: c.agenceOrigine ?? '', postePrecedent: c.postePrecedent ?? '',
    telephone: c.telephone ?? '', dateConfirmation: c.dateConfirmation ?? '',
    sanctions: c.sanctions ?? '', observations: c.observations ?? '', notes: c.notes ?? '',
    poste: c.affectation?.poste ?? '', structureNom: c.affectation?.structureNom ?? '',
    reference: c.affectation?.reference ?? '', enPoste: String(c.enPoste)
  }
}

/** Bouton carré sans libellé : le texte reste accessible via title / aria-label. */
function Icone({
  titre, onClick, children, variante = 'neutre', disabled
}: {
  titre: string
  onClick: () => void
  children: React.ReactNode
  variante?: 'neutre' | 'primaire' | 'danger'
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={`icone ${variante}`}
      title={titre}
      aria-label={titre}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

export default function App(): React.JSX.Element {
  const [jeu, setJeu] = useState<Jeu | null>(null)
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState<Filtre>('TOUS')
  const [selection, setSelection] = useState<number | null>(null)
  const [edition, setEdition] = useState(false)
  const [form, setForm] = useState<Record<string, string>>({})
  const [confirmSuppression, setConfirmSuppression] = useState(false)
  const [confirmRestaurer, setConfirmRestaurer] = useState(false)
  const [message, setMessage] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [wilaya, setWilaya] = useState('')
  const [wilayaOuvert, setWilayaOuvert] = useState(false)
  const [sourcesOuvert, setSourcesOuvert] = useState(false)
  const [sources, setSources] = useState<SourceActive[]>([])
  const [sourcesCharge, setSourcesCharge] = useState(false)
  const grilleRef = useRef<HTMLElement | null>(null)
  const wilayaRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    void window.cadresub.chargerJeu().then((j) => {
      setJeu(j)
      if (!j.cadres.length) setMessage('Bienvenue ! Importez les classeurs pour alimenter la base.')
    })
  }, [])

  const cadres = jeu?.cadres ?? []
  const structures = useMemo(() => jeu?.structures ?? [], [jeu])
  const cadre = cadres.find((c) => c.id === selection) ?? null

  // Un seul directeur en poste par wilaya : les autres mentions de "directeur"
  // (nominations anciennes, congés, établissements) ne sont pas comptées deux fois.
  const directeursUniques = useMemo(() => {
    const parWilaya = new Map<string, Cadre>()
    for (const c of cadres) {
      if (c.affectation?.typePoste !== 'DIRECTEUR') continue
      const s = structures.find((x) => x.id === c.affectation?.structureId)
      if (!s || s.type !== 'AGENCE' || !s.codeWilaya) continue
      const actuel = parWilaya.get(s.codeWilaya)
      const date = c.affectation?.dateOccupation ?? ''
      if (!actuel || date > (actuel.affectation?.dateOccupation ?? '')) parWilaya.set(s.codeWilaya, c)
    }
    return [...parWilaya.values()]
  }, [cadres, structures])

  const idsDirecteursUniques = useMemo(
    () => new Set(directeursUniques.map((c) => c.id)),
    [directeursUniques]
  )

  const wilayas = useMemo(() => {
    const parCode = new Map<string, string>()
    for (const s of jeu?.structures ?? []) if (s.codeWilaya) parCode.set(s.codeWilaya, s.nom)
    return [...parCode.entries()]
      .map(([code, nom]) => ({ code, nom }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [jeu])

  const wilayaParId = useMemo(() => {
    const m = new Map<number, string>()
    for (const s of jeu?.structures ?? []) if (s.codeWilaya) m.set(s.id, s.codeWilaya)
    return m
  }, [jeu])

  const wilayaParNom = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of jeu?.structures ?? []) {
      if (s.codeWilaya) m.set(s.nom.toLocaleLowerCase('fr'), s.codeWilaya)
    }
    return m
  }, [jeu])

  function codeWilaya(c: Cadre): string | null {
    const id = c.affectation?.structureId
    if (id != null && wilayaParId.has(id)) return wilayaParId.get(id) ?? null
    const nom = c.affectation?.structureNom
    return nom ? wilayaParNom.get(nom.toLocaleLowerCase('fr')) ?? null : null
  }

  useEffect(() => {
    function clavier(e: KeyboardEvent): void {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault()
        if (sourcesOuvert) setSourcesOuvert(false)
        else void ouvrirSources()
        return
      }
      if (e.key === 'Escape') {
        if (sourcesOuvert) setSourcesOuvert(false)
        else if (wilayaOuvert) setWilayaOuvert(false)
        else if (selection !== null) fermer()
      }
    }
    window.addEventListener('keydown', clavier)
    return () => window.removeEventListener('keydown', clavier)
  }, [selection, sourcesOuvert, wilayaOuvert])

  useEffect(() => {
    if (!wilayaOuvert) return
    function clicHors(e: MouseEvent): void {
      if (wilayaRef.current && !wilayaRef.current.contains(e.target as Node)) setWilayaOuvert(false)
    }
    document.addEventListener('mousedown', clicHors)
    return () => document.removeEventListener('mousedown', clicHors)
  }, [wilayaOuvert])

  const visibles = useMemo(() => {
    const q = recherche.toLocaleLowerCase('fr').trim()
    return cadres.filter((c) => {
      if (q && !`${c.nomComplet} ${c.nomAr ?? ''} ${c.affectation?.structureNom ?? ''} ${c.affectation?.poste ?? ''}`.toLocaleLowerCase('fr').includes(q)) return false
      if (wilaya && codeWilaya(c) !== wilaya) return false
      switch (filtre) {
        case 'DIRECTEUR': return idsDirecteursUniques.has(c.id)
        case 'SOUS_DIRECTEUR': return c.affectation?.typePoste === 'SOUS_DIRECTEUR'
        case 'CES': return estCES(c)
        default: return true
      }
    })
  }, [cadres, recherche, filtre, wilaya, wilayaParId, wilayaParNom, idsDirecteursUniques])

  // AOS : les cartes n'apparaissent que lorsqu'elles entrent dans la zone visible.
  useEffect(() => {
    const grille = grilleRef.current
    if (!grille) return
    const cartes = Array.from(grille.querySelectorAll<HTMLElement>('.carte'))
    cartes.forEach((carte) => carte.classList.remove('visible'))

    let image = 0
    const reveler = (): void => {
      const zone = grille.getBoundingClientRect()
      cartes.forEach((carte) => {
        if (carte.classList.contains('visible')) return
        const rect = carte.getBoundingClientRect()
        if (rect.top < zone.bottom - 16 && rect.bottom > zone.top + 16) {
          carte.classList.add('visible')
        }
      })
    }
    const planifier = (): void => {
      if (image) return
      image = window.requestAnimationFrame(() => { image = 0; reveler() })
    }

    planifier()
    grille.addEventListener('scroll', planifier, { passive: true })
    window.addEventListener('resize', planifier)
    return () => {
      grille.removeEventListener('scroll', planifier)
      window.removeEventListener('resize', planifier)
      if (image) window.cancelAnimationFrame(image)
    }
  }, [visibles])

  function ouvrir(c: Cadre): void {
    setSelection(c.id)
    setEdition(false)
    setConfirmSuppression(false)
    setForm(formulaire(c))
  }

  function fermer(): void {
    setSelection(null)
    setEdition(false)
    setConfirmSuppression(false)
  }

  async function ouvrirSources(): Promise<void> {
    setSourcesOuvert(true)
    setSourcesCharge(true)
    try {
      const etat = await window.cadresub.sources()
      setSources(etat.fichiers)
    } catch (e) {
      setMessage(`Sources indisponibles : ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSourcesCharge(false)
    }
  }

  async function basculerSource(nom: string, inclus: boolean): Promise<void> {
    const suivants = sources.map((s) => (s.nom === nom ? { ...s, inclus } : s))
    setSources(suivants)
    try {
      setSources((await window.cadresub.definirSources(suivants.filter((s) => !s.inclus).map((s) => s.nom))).fichiers)
    } catch (e) {
      setMessage(`Enregistrement des sources impossible : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function inclureTout(): Promise<void> {
    setSources(sources.map((s) => ({ ...s, inclus: true })))
    try {
      setSources((await window.cadresub.definirSources([])).fichiers)
    } catch (e) {
      setMessage(`Enregistrement des sources impossible : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function appliquerSources(): Promise<void> {
    setSourcesOuvert(false)
    await importer()
  }

  async function importer(): Promise<void> {
    setOccupe(true)
    setMessage('Import en cours…')
    try {
      const dossier = (await window.cadresub.dossierParDefaut()) ?? (await window.cadresub.choisirDossier())
      if (!dossier) { setMessage('Import annulé.'); return }
      const rapport: RapportImport = await window.cadresub.importer(dossier)
      setJeu(await window.cadresub.chargerJeu())
      fermer()
      setMessage(`${rapport.message} ${rapport.cadres} cadres importés en ${rapport.dureeMs} ms.`)
    } catch (e) {
      setMessage(`Erreur d'import : ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setOccupe(false)
    }
  }

  async function restaurer(): Promise<void> {
    setConfirmRestaurer(false)
    setOccupe(true)
    setMessage('Restauration de la base d’origine…')
    try {
      const rapport = await window.cadresub.restaurerBase()
      setJeu(await window.cadresub.chargerJeu())
      fermer()
      setMessage(`Base restaurée : ${rapport.cadres} cadres, ${rapport.evenements} événements, ${rapport.conflits} conflits.`)
    } catch (e) {
      setMessage(`Restauration impossible : ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setOccupe(false)
    }
  }

  async function enregistrer(): Promise<void> {
    if (!cadre) return
    const v = (k: string): string => form[k] ?? ''
    const nul = (k: string): string | null => v(k) || null
    try {
      setJeu(await window.cadresub.modifierCadre({
        id: cadre.id,
        champs: {
          nom: v('nom'), prenom: v('prenom'), nomAr: nul('nomAr'),
          sexe: (nul('sexe') ?? null) as Cadre['sexe'],
          dateNaissance: nul('dateNaissance'), dateRecrutement: nul('dateRecrutement'),
          dateRetraite: nul('dateRetraite'), catSec: nul('catSec'), diplome: nul('diplome'),
          numero: nul('numero'), boite: nul('boite'), grade: nul('grade'), age: nul('age'),
          agenceOrigine: nul('agenceOrigine'), postePrecedent: nul('postePrecedent'),
          telephone: nul('telephone'), dateConfirmation: nul('dateConfirmation'),
          sanctions: nul('sanctions'), observations: nul('observations'), notes: nul('notes'),
          enPoste: v('enPoste') === 'true',
          affectation: { poste: nul('poste'), structureNom: nul('structureNom'), reference: nul('reference') }
        }
      }))
      setEdition(false)
      setMessage('Modifications enregistrées.')
    } catch (e) {
      setMessage(`Erreur : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function supprimer(): Promise<void> {
    if (!cadre) return
    setJeu(await window.cadresub.supprimerCadre(cadre.id))
    fermer()
    setMessage('Cadre supprimé.')
  }

  async function resoudre(id: number, valeur: string): Promise<void> {
    setJeu(await window.cadresub.resoudreConflit(id, valeur))
  }

  async function exporter(): Promise<void> {
    if (!jeu) return
    const colonnes = [
      { titre: 'N° (base)', cle: 'id', largeur: 7 },
      { titre: 'N° (source)', cle: 'numero', largeur: 11 },
      { titre: 'N° boîte', cle: 'boite', largeur: 10 },
      { titre: 'Nom et prénom', cle: 'nomComplet', largeur: 30 },
      { titre: 'Nom arabe', cle: 'nomAr', largeur: 26 },
      { titre: 'Poste', cle: 'poste', largeur: 22 },
      { titre: 'Dernier poste occupé', cle: 'postePrecedent', largeur: 32 },
      { titre: 'Structure', cle: 'structure', largeur: 24 },
      { titre: "Agence d'origine", cle: 'agenceOrigine', largeur: 20 },
      { titre: 'Cat/Sect', cle: 'catSec', largeur: 12 },
      { titre: 'Grade', cle: 'grade', largeur: 10 },
      { titre: 'Âge', cle: 'age', largeur: 9 },
      { titre: 'Naissance', cle: 'dateNaissance', largeur: 16 },
      { titre: 'En poste', cle: 'enPoste', largeur: 10 },
      { titre: 'Sources', cle: 'sources', largeur: 40 },
      { titre: 'Conflits', cle: 'conflits', largeur: 10 }
    ]
    const lignes = visibles.map((c) => ({
      id: c.id, numero: c.numero ?? '', boite: c.boite ?? '', nomComplet: c.nomComplet, nomAr: c.nomAr ?? '',
      poste: c.affectation?.poste ?? '', postePrecedent: c.postePrecedent ?? '',
      structure: c.affectation?.structureNom ?? '', agenceOrigine: c.agenceOrigine ?? '',
      catSec: c.catSec ?? '', grade: c.grade ?? '', age: c.age ?? '',
      dateNaissance: formatDate(c.dateNaissance),
      enPoste: c.enPoste ? 'Oui' : 'Non', sources: c.sources.join(' ; '), conflits: c.nbConflits
    }))
    const chemin = await window.cadresub.exporterExcel('cadresub-cadres.xlsx', 'Cadres', colonnes, lignes)
    if (chemin) setMessage(`Export terminé : ${chemin}`)
  }

  const evenements = cadre ? jeu?.evenements.filter((e) => e.cadreId === cadre.id) ?? [] : []
  const conges = cadre ? jeu?.conges.filter((c) => c.cadreId === cadre.id) ?? [] : []
  const conflits = cadre ? jeu?.conflits.filter((c) => c.cadreId === cadre.id) ?? [] : []

  return (
    <div className="app">
      <div className="motif" aria-hidden="true" />

      <header className="en-tete">
        <div className="marque">
          <img className="logo-img" src="./cnas-logo.png" alt="Logo CNAS" />
          <div>
            <h1>cadresub</h1>
            <p>Cadres dirigeants · CNAS</p>
          </div>
        </div>
        <div className="actions">
          <button className="action" onClick={() => void exporter()} disabled={!cadres.length}>
            <Picto nom="telecharger" taille={15} /> Exporter
          </button>
          <button className="action" onClick={() => void window.cadresub.sauvegarder().then((p) => p && setMessage(`Sauvegardé : ${p}`))}>
            <Picto nom="sauvegarder" taille={15} /> Sauvegarder
          </button>
          <button className="action" onClick={() => setConfirmRestaurer(true)} disabled={occupe}>
            <Picto nom="restaurer" taille={15} /> Restaurer
          </button>
          <button className="action principale" onClick={() => void importer()} disabled={occupe}>
            {occupe ? <Picto nom="chargement" taille={15} className="spin" /> : <Picto nom="importer" taille={15} />}
            {occupe ? 'Import…' : 'Importer'}
          </button>
        </div>
      </header>

      {confirmRestaurer && (
        <div className="bandeau alerte">
          <Picto nom="bouclier" taille={16} />
          <span>Restaurer la base d’origine ? Les modifications et suppressions seront perdues.</span>
          <button className="action principale" onClick={() => void restaurer()}>Confirmer</button>
          <button className="action" onClick={() => setConfirmRestaurer(false)}>Annuler</button>
        </div>
      )}
      {message && !confirmRestaurer && (
        <div className="bandeau"><Picto nom="valide" taille={15} /> {message}</div>
      )}

      <section className="statistiques">
        <Stat valeur={cadres.length} libelle="Nombre des cadres" icone={<Picto nom="utilisateurs" taille={18} />} teinte="bleu" />
        <Stat valeur={directeursUniques.length} libelle="Nombre de directeurs" icone={<Picto nom="fichier" taille={18} />} teinte="menthe" />
        <Stat valeur={cadres.filter((c) => c.affectation?.typePoste === 'SOUS_DIRECTEUR').length} libelle="Nombre de sous-directeurs" icone={<Picto nom="batiment" taille={18} />} teinte="ciel" />
        <Stat valeur={cadres.filter(estCES).length} libelle="Nombre de CES" icone={<Picto nom="utilisateurs" taille={18} />} teinte="navy" />
      </section>

      <div className="outils">
        <div className="recherche">
          <Picto nom="recherche" taille={17} />
          <input
            type="search"
            placeholder="Rechercher un cadre, une structure, un poste…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        </div>
        <div className="wilaya" ref={wilayaRef}>
          <span>Wilaya</span>
          <button
            type="button"
            className={`wilaya-bouton ${wilayaOuvert ? 'ouvert' : ''}`}
            aria-haspopup="listbox"
            aria-expanded={wilayaOuvert}
            onClick={() => setWilayaOuvert((v) => !v)}
          >
            <span>{wilayas.find((w) => w.code === wilaya)?.nom ?? 'Toutes les wilayas'}</span>
            <Picto nom="chevron" taille={13} className="chevron" />
          </button>
          {wilayaOuvert && (
            <div className="wilaya-menu" role="listbox" aria-label="Choisir une wilaya">
              <button
                type="button"
                role="option"
                aria-selected={!wilaya}
                className={`wilaya-option ${!wilaya ? 'active' : ''}`}
                onClick={() => { setWilaya(''); setWilayaOuvert(false) }}
              >
                Toutes les wilayas
              </button>
              {wilayas.map((w) => (
                <button
                  key={w.code}
                  type="button"
                  role="option"
                  aria-selected={wilaya === w.code}
                  className={`wilaya-option ${wilaya === w.code ? 'active' : ''}`}
                  onClick={() => { setWilaya(w.code); setWilayaOuvert(false) }}
                >
                  {w.nom}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="puces">
          {FILTRES.map((f) => (
            <button key={f.cle} className={`puce ${filtre === f.cle ? 'active' : ''}`} onClick={() => setFiltre(f.cle)}>
              {f.libelle}
            </button>
          ))}
        </div>
        <span className="compte">{visibles.length} résultat{visibles.length > 1 ? 's' : ''}</span>
      </div>

      <main className="grille" ref={grilleRef}>
        {visibles.map((c) => (
          <article
            key={c.id}
            className="carte"
            tabIndex={0}
            onClick={() => ouvrir(c)}
            onKeyDown={(e) => { if (e.key === 'Enter') ouvrir(c) }}
          >
            <div className="carte-haut">
              <div className="avatar">{initiales(c)}</div>
              <div className="carte-identite">
                <h3>{c.nomComplet}</h3>
                {c.nomAr && <p className="arabe">{c.nomAr}</p>}
              </div>
              {c.nbConflits > 0 && <span className="pastille">{c.nbConflits}</span>}
            </div>
            <div className="carte-tags">
              <span className="tag poste"><Picto nom="fichier" taille={11} /> {c.affectation?.poste ?? 'Sans poste'}</span>
              <span className="tag"><Picto nom="batiment" taille={11} /> {c.affectation?.structureNom ?? 'Structure inconnue'}</span>
            </div>
            <div className="carte-infos">
              <span>Grade <b>{c.grade ?? '—'}</b></span>
              <span>Âge <b>{c.age ?? '—'}</b></span>
              <span>Cat / Sect <b>{c.catSec ?? '—'}</b></span>
              <span>Naissance <b>{formatDate(c.dateNaissance)}</b></span>
              <span>Sources <b>{c.sources.length}</b></span>
            </div>
            <div className="carte-bas">
              <span className={`statut ${c.enPoste ? 'actif' : ''}`}>{c.enPoste ? 'En poste' : 'Ancien cadre'}</span>
              <span className="voir">Détails <Picto nom="chevron" taille={13} /></span>
            </div>
          </article>
        ))}
        {!visibles.length && <div className="vide">Aucun cadre ne correspond à votre recherche.</div>}
      </main>

      {sourcesOuvert && (
        <div className="voile" onMouseDown={(e) => { if (e.target === e.currentTarget) setSourcesOuvert(false) }}>
          <div className="sources-panel" role="dialog" aria-modal="true" aria-label="Sources de données">
            <div className="sources-entete">
              <div>
                <h2>Sources de données</h2>
                <p>Cochez les classeurs à inclure dans l’import. Raccourci : Ctrl + Shift + T.</p>
              </div>
              <Icone titre="Fermer" onClick={() => setSourcesOuvert(false)}><Picto nom="fermer" taille={17} /></Icone>
            </div>
            <div className="sources-liste">
              {sourcesCharge && <p className="rien">Chargement…</p>}
              {!sourcesCharge && !sources.length && <p className="rien">Aucun classeur trouvé.</p>}
              {!sourcesCharge && sources.map((s) => (
                <label key={s.nom} className={`source ${s.inclus ? 'incluse' : 'exclue'}`}>
                  <input type="checkbox" checked={s.inclus} onChange={(e) => void basculerSource(s.nom, e.target.checked)} />
                  <span>{s.nom}</span>
                  <em>{s.inclus ? 'Incluse' : 'Exclue'}</em>
                </label>
              ))}
            </div>
            <div className="sources-pied">
              <span>{sources.filter((s) => !s.inclus).length} exclue(s)</span>
              <button className="action" onClick={() => void inclureTout()}>Tout inclure</button>
              <button className="action" onClick={() => setSourcesOuvert(false)}>Fermer</button>
              <button className="action principale" onClick={() => void appliquerSources()} disabled={occupe || sourcesCharge}>
                {occupe ? 'Import…' : 'Appliquer et réimporter'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selection !== null && cadre && (
        <div className="voile" onMouseDown={(e) => { if (e.target === e.currentTarget) fermer() }}>
          <div
            className="modale"
            data-mode={edition ? 'edition' : confirmSuppression ? 'suppression' : 'lecture'}
            role="dialog"
            aria-modal="true"
            aria-label={`Détails de ${cadre.nomComplet}`}
          >
            <div className="modale-entete">
              <div className="avatar grand">{initiales(cadre)}</div>
              <div className="modale-titre">
                <h2>{cadre.nomComplet}</h2>
                {cadre.nomAr && <p className="arabe">{cadre.nomAr}</p>}
                <p className="sous-titre">{cadre.affectation?.poste ?? 'Sans poste'} · {cadre.affectation?.structureNom ?? 'Structure inconnue'}</p>
              </div>
              <div className="modale-actions" key={edition ? 'edition' : confirmSuppression ? 'suppression' : 'lecture'}>
                <div className="modale-icones">
                  {!edition && !confirmSuppression && (
                    <>
                      <Icone titre="Modifier ce cadre" onClick={() => { setForm(formulaire(cadre)); setEdition(true); setConfirmSuppression(false) }}>
                        <Picto nom="crayon" taille={16} />
                      </Icone>
                      <Icone titre="Supprimer ce cadre" variante="danger" onClick={() => { setConfirmSuppression(true); setEdition(false) }}>
                        <Picto nom="corbeille" taille={16} />
                      </Icone>
                    </>
                  )}
                  {edition && (
                    <>
                      <Icone titre="Enregistrer les modifications" variante="primaire" onClick={() => void enregistrer()}>
                        <Picto nom="check" taille={17} />
                      </Icone>
                      <Icone titre="Annuler la modification" onClick={() => setEdition(false)}>
                        <Picto nom="annuler" taille={16} />
                      </Icone>
                    </>
                  )}
                  {confirmSuppression && (
                    <>
                      <Icone titre="Confirmer la suppression" variante="danger" onClick={() => void supprimer()}>
                        <Picto nom="corbeille" taille={16} />
                      </Icone>
                      <Icone titre="Annuler la suppression" onClick={() => setConfirmSuppression(false)}>
                        <Picto nom="fermer" taille={16} />
                      </Icone>
                    </>
                  )}
                  <Icone titre="Fermer" onClick={fermer}><Picto nom="fermer" taille={17} /></Icone>
                </div>
              </div>
            </div>

            {confirmSuppression && (
              <div className="confirmation">
                <Picto nom="bouclier" taille={16} />
                <span>Supprimer définitivement ce cadre, ses événements et ses congés ?</span>
              </div>
            )}

            <div className="modale-corps" key={edition ? 'formulaire' : 'sections'}>
              {edition ? (
                <div className="formulaire">
                  {(['identite', 'affectation'] as const).map((groupe) => (
                    <section key={groupe}>
                      <h3>{groupe === 'identite' ? 'Identité' : 'Affectation'}</h3>
                      <div className="champs">
                        {CHAMPS_FORM.filter((ch) => ch.groupe === groupe).map((ch) => (
                          <label key={ch.cle} className={ch.type === 'textarea' ? 'large' : ''}>
                            <span>{ch.libelle}</span>
                            {ch.type === 'select' ? (
                              <select value={form[ch.cle] ?? ''} onChange={(e) => setForm({ ...form, [ch.cle]: e.target.value })}>
                                {ch.options?.map((o) => <option key={o} value={o}>{o === '' ? '—' : o === 'true' ? 'Oui' : o === 'false' ? 'Non' : o}</option>)}
                              </select>
                            ) : ch.type === 'textarea' ? (
                              <textarea rows={2} value={form[ch.cle] ?? ''} onChange={(e) => setForm({ ...form, [ch.cle]: e.target.value })} />
                            ) : (
                              <input type={ch.type === 'date' ? 'date' : 'text'} value={form[ch.cle] ?? ''} onChange={(e) => setForm({ ...form, [ch.cle]: e.target.value })} />
                            )}
                          </label>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <Sections cadre={cadre} evenements={evenements} conges={conges} conflits={conflits} resoudre={resoudre} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({
  valeur, libelle, icone, teinte
}: {
  valeur: number
  libelle: string
  icone: React.ReactNode
  teinte: string
}): React.JSX.Element {
  return (
    <div className={`stat ${teinte}`}>
      <span className="stat-icon">{icone}</span>
      <div><strong>{valeur.toLocaleString('fr-FR')}</strong><span>{libelle}</span></div>
    </div>
  )
}

function Sections({
  cadre, evenements, conges, conflits, resoudre
}: {
  cadre: Cadre
  evenements: { id: number; type: string; date: string | null; poste: string | null; structureNom: string | null; decision: string | null }[]
  conges: { id: number; dateDepart: string | null; dateRetour: string | null; joursAccordes: number | null; structureNom: string | null }[]
  conflits: { id: number; champ: string; valeurs: { valeur: string; source: string }[]; retenue: string; resolu: boolean }[]
  resoudre: (id: number, valeur: string) => Promise<void>
}): React.JSX.Element {
  const identite: [string, string | null | undefined][] = [
    ['N° (source)', cadre.numero], ['N° boîte', cadre.boite], ['Sexe', cadre.sexe],
    ['Naissance', formatDate(cadre.dateNaissance)], ['Âge', cadre.age],
    ['Recrutement', formatDate(cadre.dateRecrutement)], ['Retraite', formatDate(cadre.dateRetraite)],
    ['Cat / Sect', cadre.catSec], ['Grade', cadre.grade],
    ['Diplôme', cadre.diplome], ['Téléphone', cadre.telephone],
    ["Agence d'origine", cadre.agenceOrigine],
    ['Dernier poste occupé', cadre.postePrecedent],
    ['Confirmation', formatDate(cadre.dateConfirmation)], ['Sanctions', cadre.sanctions],
    ['Observations', cadre.observations], ['Notes', cadre.notes]
  ]
  const affectation = cadre.affectation
  return (
    <div className="sections">
      <section>
        <h3>Identité</h3>
        <div className="details">
          {identite.filter(([, v]) => v).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
        </div>
      </section>

      {affectation && (
        <section>
          <h3>Affectation</h3>
          <div className="details">
            <div><span>Poste</span><b>{affectation.poste ?? '—'}</b></div>
            <div><span>Structure</span><b>{affectation.structureNom ?? '—'}</b></div>
            <div><span>Domaine</span><b>{affectation.domaine ?? '—'}</b></div>
            <div><span>Occupation</span><b>{formatDate(affectation.dateOccupation)}</b></div>
            <div><span>Référence</span><b>{affectation.reference ?? '—'}</b></div>
            <div><span>Intérimaire</span><b>{affectation.interimaire ? 'Oui' : 'Non'}</b></div>
          </div>
          <p className="source">{affectation.source}</p>
        </section>
      )}

      <section>
        <h3>Événements <em>{evenements.length}</em></h3>
        <div className="listes">
          {evenements.map((e) => (
            <div key={e.id} className="ligne">
              <span className="pastille-type">{e.type}</span>
              <b>{formatDate(e.date)}</b><span>{e.poste ?? '—'}</span><span>{e.structureNom ?? '—'}</span>
              {e.decision && <small>{e.decision}</small>}
            </div>
          ))}
          {!evenements.length && <p className="rien">Aucun événement</p>}
        </div>
      </section>

      <section>
        <h3>Congés <em>{conges.length}</em></h3>
        <div className="listes">
          {conges.map((c) => (
            <div key={c.id} className="ligne">
              <b>{formatDate(c.dateDepart)} → {formatDate(c.dateRetour)}</b>
              <span>{c.joursAccordes ?? '—'} jours</span><span>{c.structureNom ?? '—'}</span>
            </div>
          ))}
          {!conges.length && <p className="rien">Aucun congé</p>}
        </div>
      </section>

      {conflits.length > 0 && (
        <section>
          <h3>Conflits <em>{conflits.length}</em></h3>
          {conflits.map((c) => (
            <div key={c.id} className="conflit">
              <div className="conflit-titre"><strong>{c.champ}</strong>{c.resolu && <em>résolu</em>}</div>
              {c.valeurs.map((v, i) => (
                <button key={i} className={v.valeur === c.retenue ? 'retenu' : ''} onClick={() => void resoudre(c.id, v.valeur)}>
                  <span>{v.valeur}</span><small>{v.source}</small>
                </button>
              ))}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
