// API exposée au renderer, conformément au contrat CadresubApi.
import { contextBridge, ipcRenderer } from 'electron'
import type { CadresubApi } from '@shared/types'

const api: CadresubApi = {
  chargerJeu: () => ipcRenderer.invoke('cadresub:chargerJeu'),
  choisirDossier: () => ipcRenderer.invoke('cadresub:choisirDossier'),
  importer: (dossier) => ipcRenderer.invoke('cadresub:importer', dossier),
  dossierParDefaut: () => ipcRenderer.invoke('cadresub:dossierParDefaut'),
  exporterExcel: (nomFichier, titre, colonnes, lignes) =>
    ipcRenderer.invoke('cadresub:exporterExcel', nomFichier, titre, colonnes, lignes),
  modifierCadre: (m) => ipcRenderer.invoke('cadresub:modifierCadre', m),
  supprimerCadre: (id) => ipcRenderer.invoke('cadresub:supprimerCadre', id),
  restaurerBase: () => ipcRenderer.invoke('cadresub:restaurerBase'),
  resoudreConflit: (id, valeur) => ipcRenderer.invoke('cadresub:resoudreConflit', id, valeur),
  definirAgeRetraite: (age) => ipcRenderer.invoke('cadresub:definirAgeRetraite', age),
  sauvegarder: () => ipcRenderer.invoke('cadresub:sauvegarder'),
  sources: () => ipcRenderer.invoke('cadresub:sources'),
  definirSources: (exclues) => ipcRenderer.invoke('cadresub:definirSources', exclues)
}

contextBridge.exposeInMainWorld('cadresub', api)
