import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockDb } from '../../mocks/db'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import * as download from '../../utils/download'

afterEach(() => vi.restoreAllMocks())

const amount = (text: string | null | undefined) =>
  Number((text ?? '').replace(/−/g, '-').replace(/[^\d-]/g, ''))

describe('Bilan', () => {
  it('compte les paiements valides du mois choisi et exporte ce qui est affiché', async () => {
    const save = vi.spyOn(download, 'triggerBlobDownload').mockImplementation(() => undefined)
    const user = userEvent.setup()
    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp(['/finance?tab=balance'])

    fireEvent.change(await screen.findByLabelText('Du'), { target: { value: '2025-10-01' } })
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2025-11-30' } })
    const rows = await waitFor(() => {
      const found = screen.getAllByRole('row')
      expect(found).toHaveLength(4)
      return found
    })
    expect(rows.map((row) => within(row).queryByRole('rowheader')?.textContent)).toEqual([
      undefined,
      'Octobre',
      'Novembre',
      'Total',
    ])
    const inPeriod = (rows: { school: string; status: string; paid_at: string; amount: number }[]) =>
      rows
        .filter((r) => r.school === SCHOOL_A_ID && r.status === 'VALID')
        .filter((r) => r.paid_at >= '2025-10-01' && r.paid_at < '2025-12-01')
        .reduce((sum, r) => sum + r.amount, 0)
    const [collected, salaries, balance] = within(rows[3]!)
      .getAllByRole('cell')
      .map((cell) => amount(cell.textContent))
    expect(collected).toBe(inPeriod(mockDb.payments))
    expect(salaries).toBe(inPeriod(mockDb.salaryPayments))
    expect(salaries).toBeGreaterThan(0)
    expect(balance).toBe(collected! - salaries!)

    await user.click(screen.getByRole('button', { name: 'Exporter en CSV' }))
    const [blob, filename] = save.mock.calls[0]!
    expect(filename).toBe('bilan-2025-10-01-2025-11-30.csv')
    expect(await blob.text()).toContain(`Total;${collected};${salaries};${balance}`)

    await user.click(screen.getByRole('button', { name: 'Exporter l’historique' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
  })

  it('refuse une période à l’envers', async () => {
    seedMockSessionCookie('caisse@ecole-demo-a.test')
    renderApp(['/finance?tab=balance'])
    fireEvent.change(await screen.findByLabelText('Du'), { target: { value: '2026-02-01' } })
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-01-01' } })
    expect(await screen.findByText(/doit précéder la date de fin/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
