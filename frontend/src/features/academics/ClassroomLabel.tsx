export interface ClassroomLabelProps {
  name: string
  color: string
}

/** Étiquette de classe à la couleur du cahier de son niveau (voir useNotebookColor). */
export function ClassroomLabel({ name, color }: ClassroomLabelProps) {
  return (
    <span
      className="inline-block align-middle whitespace-nowrap rounded pl-3 pr-2 py-0.5 text-xs font-semibold text-white bg-[linear-gradient(to_right,rgb(0_0_0/0.28)_0_4px,transparent_4px)]"
      style={{ backgroundColor: color }}
    >
      {name}
    </span>
  )
}
