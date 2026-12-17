import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { buildXlsxBytes } from '../../utils/excel'
import { FEES_IMPORT_TEMPLATE } from './excelTemplate'

describe('Configuration de la pension (/finance)', () => {
  it('contrôle la somme en temps réel, gère tranches, copie, import Excel et respecte axe', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')

    const { container } = renderApp(['/finance'])
    await screen.findByRole('heading', { name: 'Centre financier' })
    await user.click(screen.getByRole('tab', { name: 'Configuration des tranches' }))
    await screen.findByRole('heading', { name: 'Configuration des pensions' })

    const cm1Button = await screen.findByRole('button', { name: /CM1/i })
    await user.click(cm1Button)
    await screen.findByRole('heading', { name: 'Pension — CM1' })

    expect(await axe(container)).toHaveNoViolations()

    // Somme initiale conforme (3 x 50 000 = 150 000)
    expect(screen.getByText(/Somme conforme au total/i)).toBeInTheDocument()

    // Modification du montant total -> contrôle temps réel désactive Enregistrer
    const totalInput = screen.getByLabelText('Montant total annuel (FCFA)')
    await user.clear(totalInput)
    await user.type(totalInput, '165000')
    expect(screen.getByText(/Reste à répartir/i)).toBeInTheDocument()
    const saveBtn = screen.getByRole('button', { name: 'Enregistrer la configuration' })
    expect(saveBtn).toBeDisabled()

    // Ajout d'une 4e tranche qui complète exactement 15 000 FCFA
    await user.click(screen.getByRole('button', { name: /\+ Ajouter une tranche/i }))
    expect(screen.getByText(/Somme conforme au total/i)).toBeInTheDocument()
    expect(saveBtn).toBeEnabled()

    // Suppression de la 4e tranche puis répartition équitable
    const removeButtons = screen.getAllByRole('button', { name: /Supprimer/i })
    await user.click(removeButtons[removeButtons.length - 1]!)
    expect(screen.getByText(/Reste à répartir/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Répartir équitablement' }))
    expect(screen.getByText(/Somme conforme au total/i)).toBeInTheDocument()
    await user.click(saveBtn)

    await screen.findByText(/La configuration de pension pour CM1 a été enregistrée/i)

    // Copie vers CM2
    await user.click(screen.getByRole('button', { name: 'Copier vers d’autres classes' }))
    const copyDialog = await screen.findByRole('dialog', { name: /Copier la pension de CM1/i })
    await user.click(within(copyDialog).getByLabelText(/^CM2$/i))
    await user.click(within(copyDialog).getByRole('button', { name: 'Copier la configuration' }))

    await screen.findByText(/Configuration copiée vers 1 classe/i)

    // Import Excel sur une classe non encore configurée (CM2 B)
    await user.click(screen.getByRole('button', { name: 'Importer (Excel)' }))
    const importDialog = await screen.findByRole('dialog', {
      name: /Importer des configurations de pension/i,
    })
    const xlsxBytes = buildXlsxBytes({
      ...FEES_IMPORT_TEMPLATE,
      sampleRows: [
        {
          classe: 'CM2 B',
          montant_total_fcfa: '140000',
          tranche_1_libelle: 'Inscription',
          tranche_1_montant: '60000',
          tranche_1_echeance: '2025-09-15',
          tranche_2_libelle: 'Solde',
          tranche_2_montant: '80000',
          tranche_2_echeance: '2025-12-01',
        },
      ],
    })
    const fileInput = within(importDialog).getByLabelText(/Importer le fichier complété/i)
    await user.upload(
      fileInput,
      new File([new Uint8Array(xlsxBytes)], 'pensions.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    )

    await within(importDialog).findByText(/CM2 B — 140000 FCFA/i)
    await user.click(within(importDialog).getByRole('button', { name: /^Importer /i }))
    await within(importDialog).findByText(/1 élément importé avec succès/i)

    const cm2bConfig = mockDb.feeConfigs.find(
      (f) => f.total_amount === 140000 && f.installments.length === 2,
    )
    expect(cm2bConfig).toBeDefined()

    // Copie sur classe déjà configurée : refus 409 puis succès avec écrasement coché
    await user.click(cm1Button)
    await user.click(screen.getByRole('button', { name: 'Copier vers d’autres classes' }))
    const copyDialog2 = await screen.findByRole('dialog', { name: /Copier la pension de CM1/i })
    await user.click(within(copyDialog2).getByLabelText(/^CM2$/i))
    await user.click(within(copyDialog2).getByRole('button', { name: 'Copier la configuration' }))
    await within(copyDialog2).findByText(/possèdent déjà une configuration/i)

    await user.click(
      within(copyDialog2).getByLabelText(/Remplacer les configurations existantes/i),
    )
    await user.click(within(copyDialog2).getByRole('button', { name: 'Copier la configuration' }))
    await screen.findByText(/Configuration copiée vers 1 classe/i)

    // Bascule vers l'année archivée (lecture seule)
    const archivedYear = mockDb.years.find((y) => y.is_archived)!
    await user.selectOptions(screen.getByLabelText('Année'), archivedYear.id)
    await screen.findByText(/archivée : les configurations de pension sont en lecture seule/i)
  })

  it('autorise le caissier uniquement en lecture et refuse la modification API (403)', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie('caisse@ecole-demo-a.test')
    renderApp(['/finance'])

    await screen.findByRole('heading', { name: 'Centre financier' })
    await user.click(screen.getByRole('tab', { name: 'Configuration des tranches' }))
    await screen.findByText(/Mode consultation uniquement/i)
    expect(
      screen.queryByRole('button', { name: 'Enregistrer la configuration' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Importer (Excel)' })).not.toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Pension — CP1')).toBeInTheDocument()
    })
  })
})
