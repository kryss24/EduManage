export const FIELD =
  'min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm disabled:bg-[var(--color-bg)] disabled:text-[var(--color-text-muted)]'
export const TABLE_BOX = 'overflow-x-auto rounded-lg border border-[var(--color-border)]'
export const HEAD =
  'bg-[var(--color-primary-light)]/50 text-left text-sm [&_th]:px-4 [&_th]:py-2.5 [&_th]:font-medium'
export const ROWS = 'divide-y divide-[var(--color-ruling)] [&_td]:px-4 [&_td]:py-2'
/** Sur téléphone, chaque ligne devient un bloc : rien n'est caché à droite. */
export const STACKED =
  'max-sm:block max-sm:[&_thead]:sr-only max-sm:[&_tbody]:block max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-2 max-sm:[&_tr]:items-center max-sm:[&_tr]:py-2 max-sm:[&_td]:px-3 max-sm:[&_td]:py-1'
