import { bookCatalog, approvedBookMedia } from './book-catalog';
// Reviewed catalogue data is the single source for official book artwork.
export const officialMediaBySeed: Record<string,string> = Object.fromEntries(bookCatalog.references.flatMap(book => {
 const cover=approvedBookMedia(book)[0];
 return cover ? [book.seedId,...book.aliases].map(id=>[id,cover]) : [];
}));
export const officialDestinationBySeed: Record<string,string> = Object.fromEntries(bookCatalog.references.filter(book=>book.verifiedMapping).flatMap(book=>[book.seedId,...book.aliases].map(id=>[id,book.url])));
