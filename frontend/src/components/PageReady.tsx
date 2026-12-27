import { useEffect } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { NOT_FOUND_PAGE, PRIVATE_PAGES, PUBLIC_PAGES } from '../config/pages'

function titleOf(pathname: string): string {
  const page = PUBLIC_PAGES.find(({ path }) => matchPath(path, pathname))
  if (page) return page.title
  const found = PRIVATE_PAGES.find(([path]) => matchPath(path, pathname))
  return found ? `${found[1]} | EduManage` : NOT_FOUND_PAGE.title
}

/** Placé après les pages : ne s'exécute qu'une fois leur code chargé et affiché. */
export function PageReady() {
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = titleOf(pathname)
  }, [pathname])

  // La copie de la page enregistrée à la construction laisse la place à la vraie
  useEffect(() => document.getElementById('prerendu')?.remove(), [])

  return null
}
