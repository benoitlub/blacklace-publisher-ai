/** Immutable editorial assets from Echo, identical for every recipient.
 * No 1px image, tracking query, CID, external service, iframe or script.
 * The only per-recipient URL is the existing opt-out token, never an image.
 */
export const ILLUSTRATED_GAZETTE_ID="blacklace-gazette-2027-01-01-v2";
export const ILLUSTRATED_GAZETTE_SUBJECT="La Gazette de Blacklace · Notre rendez-vous musical et nos haltes de lecture";
const BASE="https://benoitlub.github.io/blacklace-echo/";
export const ILLUSTRATED_GAZETTE_IMAGES=Object.freeze({
 reboot:{src:BASE+"newsletter/images/reboot.jpg",height:313,alt:"La cascade du Reboot et son bassin, sur Blacklace Island",caption:"Cascade du Reboot · Décor diurne",href:BASE+"island/#coastal-walk%2F%23waterfall"},
 birdy:{src:BASE+"newsletter/images/birdy.jpg",height:368,alt:"La baie de Rotas depuis la terrasse du Café Birdy",caption:"Baie de Rotas · Vue depuis le Café Birdy",href:BASE+"cafe-birdy/#baie"},
 plateau:{src:BASE+"newsletter/images/plateau.jpg",height:311,alt:"Le Plateau Céleste dans son décor nocturne",caption:"Le Plateau Céleste · Décor nocturne",href:BASE+"coastal-walk/#celestial-plateau"},
});
const WEB=BASE+"newsletter/#edition-02";
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const paragraph=(s:string)=>`<p style="font:400 16px/1.6 Arial,sans-serif;color:#f1eee4;margin:0 0 16px">${s}</p>`;
const textLink=(label:string,href:string)=>`<a href="${esc(href)}" style="color:#e2c784;text-decoration:underline;font-weight:bold">${esc(label)}</a>`;
const picture=(asset:typeof ILLUSTRATED_GAZETTE_IMAGES.reboot)=>`<a href="${esc(asset.href)}" style="display:block;text-decoration:none"><img src="${esc(asset.src)}" width="552" height="${asset.height}" alt="${esc(asset.alt)}" style="display:block;width:100%;max-width:552px;height:auto;background-color:#253638;color:#e2c784;border:0;border-radius:10px;font:16px/1.5 Arial,sans-serif"></a><p style="color:#d7cdb5;font:13px/1.5 Arial,sans-serif;margin:8px 0 22px">${textLink(asset.caption,asset.href)}</p>`;
/** Gmail html body; use only for the exact v2 edition after independent approval. */
export function renderIllustratedGazette(unsubscribeUrl:string):string{
 return `<div lang="fr" style="background:#111b20;color:#f1eee4;padding:18px 10px;margin:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#19292d;border:1px solid #536c66;border-radius:16px"><tr><td style="padding:24px">
 <p style="font:bold 12px/1.5 Arial,sans-serif;letter-spacing:1.6px;color:#e2c784;margin:0 0 10px">BLACKLACE ISLAND · BNN24 · 1ER JANVIER 2027</p>
 <h1 style="font:normal 39px/1.04 Georgia,serif;color:#f4e3b4;margin:0 0 12px">La Gazette<br>de Blacklace</h1>
 <p style="font:17px/1.5 Georgia,serif;color:#d9e3dd;margin:0 0 12px">Notre rendez-vous musical et nos haltes de lecture</p>
 <p style="font:13px/1.5 Arial,sans-serif;margin:0 0 20px">${textLink("Lire la Gazette sur le site",WEB)} · Lecture libre, sans compte.</p>
 ${picture(ILLUSTRATED_GAZETTE_IMAGES.reboot)}
 <h2 style="font:bold 22px/1.3 Georgia,serif;color:#f4e3b4;margin:0 0 10px">Natasha · Regards sur l’île</h2>
 ${paragraph("Faites une pause chez Birdy ou dans le hamac de Noa. Reprenez votre lecture grâce à votre marque-page.")}
 ${picture(ILLUSTRATED_GAZETTE_IMAGES.birdy)}
 <h2 style="font:bold 22px/1.3 Georgia,serif;color:#f4e3b4;margin:0 0 10px">Nikolas · Fréquence musicale</h2>
 ${paragraph("<strong>Feuch Frequency, tous les jours de 17h30 à 18h00, heure de Paris, sur le Plateau Céleste.</strong> Aucun artiste ou public présent n’est annoncé sans vérification.")}
 ${picture(ILLUSTRATED_GAZETTE_IMAGES.plateau)}
 ${paragraph("L’édition du 31/12 est à lire comme une archive, pas un programme à venir. Les rubriques Natasha et Nikolas sont des textes fictionnels éditoriaux, pas des contributions autonomes attestées.")}
 <p style="font:13px/1.5 Arial,sans-serif;color:#d7cdb5;margin:0 0 18px">Mise en forme : Publisher. Distribution : Gérard, Blacklace Island.</p>
 <hr style="border:0;border-top:1px solid #536c66;margin:20px 0">
 <p style="font:13px/1.6 Arial,sans-serif;color:#d7cdb5;margin:0">Vous recevez cette Gazette après confirmation de votre abonnement. ${textLink("Désinscription",unsubscribeUrl)}. Les images sont des décors publics ; leur affichage dépend de votre messagerie. Aucun suivi de lecture n’est ajouté.</p>
 </td></tr></table></div>`;
}
