import {
  collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, type Timestamp, updateDoc, writeBatch,
} from 'firebase/firestore'
import type { Book } from './books'
import { db } from './firebase'

/** Books live at users/{uid}/books/{bookId}; security rules let only that user read or write them. */
const booksOf = (uid: string) => collection(db!, 'users', uid, 'books')

export type NewBook = Omit<Book, 'id' | 'createdAt'>

export function watchBooks(uid: string, onChange: (books: Book[]) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    query(booksOf(uid), orderBy('createdAt')),
    (snap) =>
      onChange(snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' }) as Omit<Book, 'id' | 'createdAt'> & { createdAt?: Timestamp }
        return { ...data, id: d.id, createdAt: data.createdAt?.toMillis?.() ?? Date.now() }
      })),
    (e) => onError?.(e),
  )
}

/** Puts the book on the shelf right away (local cache) and returns its id; `saved` settles once the server has it. */
export function addBook(uid: string, book: NewBook) {
  const ref = doc(booksOf(uid))
  const saved = setDoc(ref, { ...book, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  return { id: ref.id, saved }
}

export const updateBook = (uid: string, id: string, patch: Partial<NewBook>) =>
  updateDoc(doc(db!, 'users', uid, 'books', id), { ...patch, updatedAt: serverTimestamp() })

export const removeBook = (uid: string, id: string) => deleteDoc(doc(db!, 'users', uid, 'books', id))

/** Saves a manual order for many books at once (Arrange → custom order). */
export async function saveOrder(uid: string, ids: string[]) {
  const batch = writeBatch(db!)
  ids.forEach((id, i) => batch.update(doc(db!, 'users', uid, 'books', id), { order: (i + 1) * 10 }))
  await batch.commit()
}
