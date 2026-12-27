/** Poste donné par une école à un compte qui avait déjà un autre rôle. */
export interface MockStaffAccessRecord {
  user: string
  school: string
  role: 'SCHOOL_ADMIN' | 'CASHIER'
}

/** Poste proposé, sans réponse. L'école ne voit que le nom et le téléphone qu'elle a saisis. */
export interface MockStaffRequestRecord extends MockStaffAccessRecord {
  id: string
  first_name: string
  last_name: string
  phone?: string
  created_at: string
}
