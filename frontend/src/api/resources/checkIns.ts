import { apiFetch, giveUp } from '../client'
import type {
  ArrivalInput,
  ArrivalsDto,
  CheckInInput,
  MyCheckInDto,
  RoomCodeDto,
  TeacherArrivalsDto,
} from '../types/checkIns'

const BASE = '/check-ins/'

export const getMyCheckIn = () => apiFetch<MyCheckInDto>(`${BASE}mine/`)

/** Le serveur reconnaît le téléphone à son cookie, posé au premier pointage. */
export const checkIn = (body: CheckInInput, school?: string) =>
  apiFetch<MyCheckInDto>(BASE, { method: 'POST', body, schoolId: school, signal: giveUp() })

export const listArrivals = (date: string) =>
  apiFetch<ArrivalsDto>(`${BASE}arrivals/?${new URLSearchParams({ date })}`)

export const noteArrival = (body: ArrivalInput) =>
  apiFetch<ArrivalsDto>(`${BASE}arrivals/`, { method: 'POST', body })

export const getTeacherArrivals = (teacher: string) =>
  apiFetch<TeacherArrivalsDto>(`${BASE}teachers/${teacher}/`)

export const unlinkPhone = (teacher: string) =>
  apiFetch<TeacherArrivalsDto>(`${BASE}teachers/${teacher}/unlink-phone/`, { method: 'POST' })

export const listRoomCodes = () => apiFetch<{ results: RoomCodeDto[] }>(`${BASE}room-codes/`)

export const renewRoomCode = (room: string) =>
  apiFetch<RoomCodeDto>(`${BASE}room-codes/${room}/renew/`, { method: 'POST' })
