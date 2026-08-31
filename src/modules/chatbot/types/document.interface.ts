/**
 * Document chunk interface — replaces Python's Document class.
 * Each chunk stores its content + normalized embedding vector for cosine similarity retrieval.
 */
export interface DocumentChunk {
  content: string;
  kbId: number | null;
  kbName: string | null;
  sourceTitle: string | null;
  sourceUrl: string | null;
  embedding: number[]; // unit-normalized vector (dot product == cosine similarity)
}
