import type { ChapterComment } from '../model/types';

// Simple in-memory / local storage mock storage for chapter comments
const STORAGE_KEY = 'vflow_comments_mock';

function getStoredComments(): ChapterComment[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveComments(comments: ChapterComment[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(comments));
  } catch {
    // ignore
  }
}

export async function getChapterComments(bookId: string): Promise<ChapterComment[]> {
  const comments = getStoredComments();
  return comments.filter((c) => c.bookId === bookId);
}

export async function createChapterComment(
  bookId: string,
  chapterIndex: number,
  chapterTitle: string,
  body: string,
  userId: string | null,
  userLabel: string
): Promise<ChapterComment> {
  const comment: ChapterComment = {
    id: crypto.randomUUID(),
    bookId,
    chapterIndex,
    chapterTitle,
    body,
    userId,
    userLabel,
    createdAt: new Date().toISOString(),
  };
  const comments = getStoredComments();
  comments.unshift(comment); // Add to beginning (descending order)
  saveComments(comments);
  return comment;
}

export async function deleteChapterComment(commentId: string): Promise<void> {
  const comments = getStoredComments();
  const filtered = comments.filter((c) => c.id !== commentId);
  saveComments(filtered);
}
