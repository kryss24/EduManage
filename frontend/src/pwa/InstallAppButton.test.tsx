import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { InstallAppButton } from './InstallAppButton'

const NAME = 'Installer l’application'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Bouton d’installation', () => {
  it.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', /bouton Partager/],
    ['Android', 'Mozilla/5.0 (Linux; Android 15)', /menu ⋮/],
    ['ordinateur', 'Mozilla/5.0 (X11; Linux x86_64)', /barre d’adresse/],
  ])('explique la marche à suivre sur %s', async (_name, userAgent, step) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
    render(<InstallAppButton />)
    await userEvent.click(screen.getByRole('button', { name: NAME }))
    expect(screen.getByText(step)).toBeInTheDocument()
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('lance l’installation si le navigateur le permet, puis propose les mises à jour', async () => {
    render(<InstallAppButton />)
    const prompt = vi.fn().mockResolvedValue(undefined)
    fireEvent(window, Object.assign(new Event('beforeinstallprompt'), { prompt }))
    await userEvent.click(screen.getByRole('button', { name: NAME }))
    expect(prompt).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() => void window.dispatchEvent(new Event('appinstalled')))
    expect(screen.queryByRole('button', { name: NAME })).not.toBeInTheDocument()

    const update = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      ...navigator,
      serviceWorker: { getRegistration: () => Promise.resolve({ update }) },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Rechercher une mise à jour' }))
    await screen.findByRole('button', { name: 'Vous avez la dernière version' })
    update.mockRejectedValue(new TypeError('Failed to fetch'))
    await userEvent.click(screen.getByRole('button'))
    await screen.findByRole('button', { name: /Échec/ })
  })
})
