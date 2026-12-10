import {
  addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc,
} from 'firebase/firestore'
import type { Book } from './books'
import { db } from './firebase'

/** Books live at users/{uid}/books/{bookId}; security rules let only that user read or write them. */
const booksOf = (uid: string) => collection(db!, 'users', uid, 'books')

export type NewBook = Omit<Book, 'id'> & { isbn?: string; coverUrl?: string; status?: 'unread' | 'reading' | 'read'; notes?: string }

export function watchBooks(uid: string, onChange: (books: Book[]) => void) {
  return onSnapshot(query(booksOf(uid), orderBy('createdAt')), (snap) =>
    onChange(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Book, 'id'>) }))),
  )
}

export const addBook = (uid: string, book: NewBook) =>
  addDoc(booksOf(uid), { ...book, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })

export const updateBook = (uid: string, id: string, patch: Partial<NewBook>) =>
  updateDoc(doc(db!, 'users', uid, 'books', id), { ...patch, updatedAt: serverTimestamp() })

export const removeBook = (uid: string, id: string) => deleteDoc(doc(db!, 'users', uid, 'books', id))
