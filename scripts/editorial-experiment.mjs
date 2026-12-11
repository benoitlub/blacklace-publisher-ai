export const experiment={id:"flute-hooks-v1",book:"FLÛTE ET RE-FLÛTE !",destination:"https://amzn.eu/d/04mModzU",variants:[{id:"humour",hook:"Le monde était parfait. Puis Ema a éternué."},{id:"philosophie",hook:"Et si une intelligence artificielle vous privait du droit de vous tromper ?"},{id:"curiosite",hook:"Une petite catastrophe. Et soudain, tout un monde déraille."}],format:"vertical-video",durationSeconds:15,windowHours:72,minimumImpressions:500};
export function evaluate(rows){
 const valid=experiment.variants.map(v=>rows.filter(r=>r.variant===v.id));
 if(valid.some(r=>r.length!==1)) return {status:"insufficient-data"};
 const data=valid.map(r=>r[0]);
 if(data.some(r=>r.windowHours!==experiment.windowHours || !r.platform || !r.postId || !Number.isInteger(r.impressions)||r.impressions<experiment.minimumImpressions||!Number.isInteger(r.linkClicks)||r.linkClicks<0||r.linkClicks>r.impressions)||new Set(data.map(r=>r.platform)).size!==1||new Set(data.map(r=>r.postId)).size!==3) return {status:"insufficient-comparable-data"};
 const ranked=data.map(r=>({variant:r.variant,ctr:r.linkClicks/r.impressions,impressions:r.impressions,clicks:r.linkClicks})).sort((a,b)=>b.ctr-a.ctr);
 return {status:"descriptive-only",ranked,replicationRequired:true,causalClaim:false,salesAttributed:false};
}
