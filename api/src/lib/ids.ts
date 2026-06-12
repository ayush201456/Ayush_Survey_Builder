import { nanoid } from 'nanoid'

const ID_LENGTH = 21

export function generateId(): string {
  return nanoid(ID_LENGTH)
}

export function nowUnix(): number {
  return Math.floor(Date.now() / 1000)
}
