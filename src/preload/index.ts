// API exposée au renderer, conformément au contrat KawadirApi.
import { contextBridge, ipcRenderer } from 'electron'
import type { KawadirApi } from '@shared/types'

const api: KawadirApi = {
  chargerJeu: () => ipcRenderer.invoke('kawadir:chargerJeu'),
  choisirDossier: () => ipcRenderer.invoke('kawadir:choisirDossier'),
  importer: (dossier) => ipcRenderer.invoke('kawadir:importer', dossier),
  dossierParDefaut: () => ipcRenderer.invoke('kawadir:dossierParDefaut'),
  exporterExcel: (nomFichier, titre, colonnes, lignes) =>
    ipcRenderer.invoke('kawadir:exporterExcel', nomFichier, titre, colonnes, lignes),
  modifierCadre: (m) => ipcRenderer.invoke('kawadir:modifierCadre', m),
  supprimerCadre: (id) => ipcRenderer.invoke('kawadir:supprimerCadre', id),
  restaurerBase: () => ipcRenderer.invoke('kawadir:restaurerBase'),
  resoudreConflit: (id, valeur) => ipcRenderer.invoke('kawadir:resoudreConflit', id, valeur),
  definirAgeRetraite: (age) => ipcRenderer.invoke('kawadir:definirAgeRetraite', age),
  sauvegarder: () => ipcRenderer.invoke('kawadir:sauvegarder')
}

contextBridge.exposeInMainWorld('kawadir', api)
