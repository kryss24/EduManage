import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EvolutionSketch } from './EvolutionSketch'

const point = (n: number, average: number | null) => ({
  sequence_id: `s${n}`,
  sequence_number: n,
  label: `Séq. ${n}`,
  average,
})

describe('EvolutionSketch', () => {
  it('décrit chaque moyenne et attend deux séquences pour tracer la courbe', () => {
    const { rerender } = render(<EvolutionSketch points={[point(1, 12), point(2, null)]} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText(/deuxième séquence publiée/i)).toBeInTheDocument()

    rerender(<EvolutionSketch points={[point(1, 12), point(2, 13.5)]} />)
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Moyennes : Séq. 1 12 sur 20, Séq. 2 13,5 sur 20',
    )
  })
})
