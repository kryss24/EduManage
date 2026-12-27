import { render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureApiClient } from '../../api/client'
import { server } from '../../mocks/node'
import { PersonAvatar } from './PersonAvatar'

afterEach(() => {
  configureApiClient(null)
  vi.restoreAllMocks()
})

describe('Photo d’un élève', () => {
  it('est demandée avec le jeton, puis affichée depuis la mémoire', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo')
    configureApiClient({
      getAccessToken: () => 'jeton',
      getSchoolId: () => null,
      refreshAccessToken: () => Promise.resolve(null),
      onSessionExpired: () => undefined,
    })
    let authorization: string | null = null
    server.use(
      http.get('/api/students/1/photo/', ({ request }) => {
        authorization = request.headers.get('Authorization')
        return HttpResponse.arrayBuffer(new ArrayBuffer(1))
      }),
    )
    const { container } = render(
      <PersonAvatar firstName="Awa" lastName="Bello" photoUrl="/api/students/1/photo/" />,
    )
    expect(container.querySelector('img')).toBeNull()
    await waitFor(() => expect(container.querySelector('img')).toHaveAttribute('src', 'blob:photo'))
    expect(authorization).toBe('Bearer jeton')
  })

  it('laisse les initiales quand elle est introuvable', async () => {
    server.use(http.get('/api/students/2/photo/', () => new HttpResponse(null, { status: 404 })))
    render(<PersonAvatar firstName="Awa" lastName="Bello" photoUrl="/api/students/2/photo/" />)
    expect(await screen.findByText('AB')).toBeInTheDocument()
  })
})
