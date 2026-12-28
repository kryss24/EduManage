import { SCHOOL_A_ID } from './constants'

const svg = (content: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">${content}</svg>`,
  )}`

/** Logo et cachet d'exemple ; la signature reste à envoyer. */
export function seedSchoolImages(): Map<string, string> {
  return new Map([
    [
      `${SCHOOL_A_ID}:logo`,
      svg(
        '<path d="M12 10h72v40c0 20-16 32-36 38C28 82 12 70 12 50z" fill="#032b61"/><path d="M24 40c9-4 17-3 24 3 7-6 15-7 24-3v24c-9-4-17-3-24 3-7-6-15-7-24-3z" fill="#fff"/><path d="M48 43v24" stroke="#032b61" stroke-width="2"/><circle cx="48" cy="25" r="7" fill="#f96604"/>',
      ),
    ],
    [
      `${SCHOOL_A_ID}:stamp`,
      svg(
        '<g fill="none" stroke="#27469b"><circle cx="48" cy="48" r="44" stroke-width="3"/><circle cx="48" cy="48" r="30" stroke-width="1.5"/></g><path d="M48 31l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#27469b"/><path id="a" d="M14 48a34 34 0 0 1 68 0" fill="none"/><text font-family="sans-serif" font-size="9" font-weight="700" fill="#27469b"><textPath href="#a" startOffset="50%" text-anchor="middle">ÉCOLE PRIMAIRE</textPath></text>',
      ),
    ],
  ])
}
