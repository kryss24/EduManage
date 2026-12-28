/** Repère discret : la personne relit des notes qu'elle a elle-même saisies. */
export function OwnGrades() {
  return <span className="text-xs font-normal text-[#853300] italic">Vos propres notes</span>
}

/** Repère pour la direction : c'est permis, mais elle doit le savoir avant de valider. */
export function OwnChild({ several = false }: { several?: boolean }) {
  return (
    <span className="text-xs font-normal text-[#853300] italic">
      {several ? 'Un enseignant y note son enfant' : 'Note son propre enfant'}
    </span>
  )
}
