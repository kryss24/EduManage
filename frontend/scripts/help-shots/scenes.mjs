import { CASHIER_SCENES, PARENT_SCENES, TEACHER_SCENES } from './scenes-people.mjs'
import { DIRECTION_SCENES } from './scenes-direction.mjs'

export const SCENES = {
    direction: { account: 'admin@ecole-demo-a.test', phone: false, scenes: DIRECTION_SCENES },
    caisse: { account: 'caisse@ecole-demo-a.test', phone: false, scenes: CASHIER_SCENES },
    enseignant: { account: 'enseignant.cp1.fr@ecole-demo-a.test', phone: true, scenes: TEACHER_SCENES },
    parent: { account: 'parent@ecole-demo-a.test', phone: true, scenes: PARENT_SCENES },
}
