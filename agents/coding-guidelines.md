# Coding guidelines

## Data import (`src/main/etl/`)

- Source workbooks live in `data/`. Filenames may change; matching is done with
  `cleLettres()` (uppercase, accents and separators removed), so rules must keep
  using normalized keys rather than raw names.
- Merge identities across sheets/files instead of creating duplicate records,
  including spelling variants of the same person. Never invent a role or a
  director count that is not literally written in the source.
- For workbooks matching `ETAT DES ONZES WILAYAS CREES*` (including the
  `(1)` variant), always **exclude** these sheets:
  - `20-05` (normalized key `2005`)
  - `DIRECTEURS SANS POSTE` (normalized key `DIRECTEURSSANSPOSTE`)

  They contain historical / no-current-post nominations and must not be
  imported. They are marked `IGNOREE` in `src/main/etl/regles.ts`.
- The corrupt workbook `Liste Nominative des Directeurs d_Agences et
  d_Etablissements CNAS.xlsx` stays excluded by default.
- Active director workbooks in `data/`: `BILAN DES NOMINATIONS DES DIRECTEURS
  .xlsx`, `DIRECTEURS D'AGENCE ACTUALISE.xlsx`, `DIRECTEURS EN CONGE 2.xlsx` and
  `LISTE DIERCTEURS.xlsx`. **Every sheet** in the nomination workbook is
  `NOMINATION_DIR`, including `2012` / `2013` whose literal `Poste Concerné`
  cells contain `S/D`. Director lists are `EFFECTIF_DIR`; the Arabic list is
  `EFFECTIF_AR`.
- Active sous-directeur workbooks added later: `BILAN  DES NOMINATIONS.xlsx`,
  `BILAN DES CONFIRMATIONS.xlsx`, `ETAT ACTUELLE DES SOUS DIRECTEUR   - Copie1.xlsx`,
  `ETAT DES SOUS DIRECTEUR.xlsx` and `ETAT GLOBAL DES SOUS DIRECTEURS.xlsx`.
  Every sheet in these files is a **sous-directeur** source
  (`NOMINATION_SD`, `INTERIM_SD`, `CONFIRMATION_SD`, `EFFECTIF_SD`), including
  `ETAT DES SOUS DIRECTEUR.xlsx` whose literal `POSTE` cells may say
  `DIRECTEUR`. Do not classify those rows as directors.
- `EFFECTIF_DIR`, `EFFECTIF_AR` and `NOMINATION_DIR` must set the **internal**
  `typePoste` to `DIRECTEUR` so the Director chip/stat works, even when the
  literal cell text looks like `S/D`. The displayed `poste` stays the literal
  cell text (`Fonction`, `Poste Concerné`, …); never display an invented
  `Directeur` label.
- Symmetrically, `NOMINATION_SD`, `INTERIM_SD`, `CONFIRMATION_SD` and
  `EFFECTIF_SD` must set the internal `typePoste` to `SOUS_DIRECTEUR`, even
  when the literal cell says `DIRECTEUR`. The displayed `poste` still comes
  from the cell (`POSTE` or `FONCTION`).
- Never import non-person rows as cadres. `lireTable()` skips: repeated header
  rows inside a sheet, and merged section-title rows (same text repeated across
  several columns), e.g. `Directeurs au niveau des agences sans poste`.
- When a sheet has both `Dernier poste occupé` and a current-post column
  (`Poste occupé actuellement` / `Poste de travail actuel`), the **current**
  column is authoritative (`POSTE_ACTUEL` in `lecture.ts`). `Dernier poste
  occupé` is history only: it must not turn a former director into a current
  `DIRECTEUR` (e.g. `ALLAMI Said`). Sheets without a current column keep using
  the generic `POSTE` field (e.g. `11 WILAYAS`).
- **Never fill a displayed field by inference.** If a workbook cell is empty,
  the corresponding app field (`poste`, `structureNom`, `observations`, …)
  stays empty. Do not inject a default `Directeur` for `11 WILAYAS`; store the
  literal cell text. Do not replace an agency cell with a referential label.
  Internal codes (`posteCode`, `domaine`, `typePoste`) may still be derived
  from the literal text so filters keep working.
- **Every workbook column must reach the app.** The source columns and their
  app fields are: `N°` → `numero`, `Nom et prenoms` → identity, `Dernier poste
  occupé` → `postePrecedent`, `Poste occupé actuellement` / `Poste de travail
  actuel` → `affectation.poste`, `Grade` → `grade`, `Age` → `age`, `Agence
  d'origine` → `agenceOrigine`, `Agence` → `affectation.structureNom`,
  `OBS` → `observations`, `Date de Naissance` → `dateNaissance`, `Date
  d'ocupation du poste` → `affectation.dateOccupation`, `BTE N°` → `boite`.
  Add each new field to `CHAMPS_SUIVIS`, `LigneCadre`, `lireLigne()`, the
  `Cadre` / `ModificationCadre` types, the form/detail/card views and the Excel
  export together.
- Header aliases must cover the spelling variants actually present in the
  workbooks: `Obsevations` (typo) → `observations`; bare `Date` in the 2012 /
  2013 director sheets → `dateNomination`; `DATE DE NAISS` / `DATE DE NAIS` /
  `DATE NAISS` → `dateNaissance`; `DATE RECRUT` / `DATE DE RECRUT` /
  `DATE RECRUTEMENT` → `dateRecrutement`; `DATE DE RETRAITE` /
  `DATE DE MISE EN RETRAITE` → `dateRetraite`; `TITRES OU DIPLÔMES` →
  `diplome`. Audit with `champDepuisLibelle()` on every header row; the only
  intentionally unmapped labels are `Total` (aggregate columns).
- Rows skipped by `lireTable()` are intentional and must be accounted for:
  repeated headers, repeated section titles, `TOTAL` rows, `POSTE VACANT`
  rows, and stray cells with neither a name nor a structure. Empty sheets
  (`Feuil1` / `Feuil2`) and the sheets marked `IGNOREE` are not data loss.
- In Arabic sheets, `رمز الولاية` is the `CODE` column. `fusionnerListesArabes()`
  merges each Arabic row with the matching French row of the same workbook
  (code first, then date + structure), keeping the Arabic spelling in `nomAr`
  instead of creating a duplicate person. Do not bypass this pass: it is what
  prevents the Arabic director list from adding extra cadres.

## App / release

- The header logo is the official CNAS logo (`src/renderer/public/cnas-logo.png`).
- Role chips are `Tous / Directeurs / Sous-directeurs / CES`. There is no
  `Assistants` filter or stat; those records stay visible under `Tous`.
  The `CES` chip and the `Nombre de CES` stat must use the **same** `estCES()`
  helper, which matches only literal `CES` / `chargé(e) d'études` posts. The
  `X résultats` counter is derived from the filtered list, so it must agree
  with the active chip, the wilaya and the search text. Do not add a catch-all
  CES filter again.
- Do not run a build, package an installer, or publish a release/tag unless
  explicitly asked.
