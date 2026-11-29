# cadresub

Gestion des cadres dirigeants CNAS — application Electron/React avec import ETL des classeurs Excel et persistance locale.

L'icône Windows (fenêtre, barre des tâches, installateur) utilise le logo officiel CNAS.

## Développement

```bash
npm install
npm run dev
```

## Builds Windows

```bash
# Installateur 64 bits (Electron 45.5.0)
npm run dist:x64

# Installateur 32 bits (Electron 43.8.13, dernière version avec support win32-ia32)
npm run dist:x86
```

Les installateurs sont générés dans `release/` :

- `cadresub Setup 1.2.0 x64.exe`
- `cadresub Setup 1.2.0 x86.exe`

Les classeurs de `data/` sont embarqués comme `extraResources` et importés automatiquement au premier lancement.
