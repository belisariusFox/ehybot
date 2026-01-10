/**
 * Utility per elaborazione testo - condivise tra documenti e crawler
 */

/**
 * Divide il testo in chunk con overlap per migliore contesto semantico
 * @param text - Il testo da dividere
 * @param chunkSize - Numero di parole per chunk (default: 500)
 * @param overlap - Numero di parole di overlap tra chunk (default: 50)
 */
export function chunkText(text: string, chunkSize: number = 500, overlap: number = 50): string[] {
  // Pulisci il testo
  const cleanText = text
    .replace(/\s+/g, ' ')  // Normalizza spazi
    .trim();
  
  if (!cleanText) return [];
  
  const words = cleanText.split(/\s+/);
  const chunks: string[] = [];
  
  // Se il testo è più corto di un chunk, ritorna tutto
  if (words.length <= chunkSize) {
    return [cleanText];
  }
  
  for (let i = 0; i < words.length; i += chunkSize - overlap) {
    const chunk = words.slice(i, i + chunkSize).join(' ');
    if (chunk.trim()) {
      chunks.push(chunk.trim());
    }
  }
  
  return chunks;
}

/**
 * Stima approssimativa del numero di token (1 token ≈ 4 caratteri per l'italiano)
 */
export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Pulisce HTML dal testo lasciando solo il contenuto testuale
 */
export function cleanHtmlContent(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

