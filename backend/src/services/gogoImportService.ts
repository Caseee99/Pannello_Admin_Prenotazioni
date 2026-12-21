import zlib from 'zlib';

export interface GogoLeg { direction:'OUTBOUND'|'RETURN'; date:string; time:string; origin:string; destination:string; detail:string; }
export interface GogoPreview {
  externalRef:string|null; confirmation:string|null; passengerName:string|null; passengerPhone:string|null;
  passengerEmail:string|null; passengers:number; ownPassengers:number|null; isGroup:boolean; groupPassengers:number|null;
  groupPratiche:number|null; groupNote:string|null; legs:GogoLeg[]; pricePerLeg:number; tariffExplanation:string;
  pdfPricePerLeg:number|null; discrepancies:any[]; warnings:string[]; notes:string; rawText:string;
}
const MONTHS:any={gen:1,feb:2,mar:3,apr:4,mag:5,giu:6,lug:7,ago:8,set:9,ott:10,nov:11,dic:12};
const pad=(n:number)=>String(n).padStart(2,'0');
const iso=(y:number,m:number,d:number)=>`${y}-${pad(m)}-${pad(d)}`;
export function tariffForPassengers(pax:number){
  if(pax<=0) return {price:0,vehicles:[] as number[],explanation:'Passeggeri non validi'};
  // Minimo costo con mezzi da 4 (€18) e da 6-7 (€23): 7=23, 8=18+18, 9=23+18.
  let best:any=null;
  for(let big=0;big<=Math.ceil(pax/4);big++) for(let small=0;small<=Math.ceil(pax/4);small++){
    if(big+small===0||big*7+small*4<pax) continue;
    const price=big*23+small*18;
    if(!best||price<best.price||(price===best.price&&big+small<best.vehicles.length))
      best={price,vehicles:[...Array(big).fill(23),...Array(small).fill(18)]};
  }
  best.explanation=`Tariffa Dashboard calcolata (non dal PDF): ${best.vehicles.join(' + ')} = €${best.price} a tratta per ${pax} passeggeri (${best.vehicles.length} mezzo/i; €18 fino a 4 pax, €23 per 6-7 pax)`;
  return best;
}
function decodePdfString(s:string){
  return s.replace(/\\([nrtbf()\\])/g,(_m,c)=>({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f','(':'(',')':')','\\':'\\'} as any)[c])
    .replace(/\\([0-7]{1,3})/g,(_m,o)=>String.fromCharCode(parseInt(o,8)));
}
function extractPdfTextLegacy(buffer:Buffer):string{
  const raw=buffer.toString('latin1'); const chunks:string[]=[];
  const streamRe=/stream\r?\n([\s\S]*?)\r?\nendstream/g; let m:any;
  while((m=streamRe.exec(raw))){
    let data=Buffer.from(m[1],'latin1');
    try{ data=zlib.inflateSync(data); }catch{ try{data=zlib.inflateRawSync(data);}catch{} }
    const content=data.toString('latin1');
    if(!/(Tj|TJ|BT)/.test(content)) continue;
    let out='';
    const tokenRe=/\((?:\\.|[^\\)])*\)\s*Tj|\[(?:[^\]]|\](?!\s*TJ))*\]\s*TJ|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Td|T\*|ET/g; let t:any;
    while((t=tokenRe.exec(content))){
      const tok=t[0];
      if(tok==='T*'||tok==='ET'){out+='\n';continue;}
      if(/Td$/.test(tok)){out+=Math.abs(Number(t[2]))>2?'\n':' ';continue;}
      const strs=[...tok.matchAll(/\((?:\\.|[^\\)])*\)/g)].map(x=>decodePdfString(x[0].slice(1,-1)));
      const hex=[...tok.matchAll(/<([0-9a-fA-F\s]+)>/g)].map(x=>Buffer.from(x[1].replace(/\s/g,''),'hex').toString('latin1'));
      out+=[...strs,...hex].join('')+' ';
    }
    if(out.trim()) chunks.push(out);
  }
  return chunks.join('\n').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
}
// I PDF Gogò usano font CID Type0: il testo è in glyph ID e serve la
// mappa ToUnicode. unpdf (PDF.js) la applica; il parser legacy resta fallback.
export async function extractPdfText(buffer:Buffer):Promise<string>{
  try{
    const {extractText,getDocumentProxy}=await import('unpdf');
    const pdf=await getDocumentProxy(new Uint8Array(buffer));
    const {text}=await extractText(pdf,{mergePages:true});
    const clean=String(text||'').replace(/\r/g,'').trim();
    if(clean.length>=20) return clean;
  }catch{ /* fallback sotto */ }
  return extractPdfTextLegacy(buffer);
}
export function parseGogoText(input:string):GogoPreview{
  const text=input.replace(/\r/g,'').replace(/[ \t]+/g,' ');
  const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
  const warnings:string[]=[]; const discrepancies:any[]=[];
  const confirmation=text.match(/CONFERMA D['’]ORDINE\s*n\.?\s*(\d+)/i)?.[1]||null;
  const externalRef=text.match(/\b(\d{2}\/\d{6})\b/)?.[1]||null;
  const email=text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0]||null;
  const phone=(text.match(/(?:\+39\s*)?(3\d{2}[\s]?\d{6,7})\b/)?.[1]||'').replace(/\s/g,'')||null;
  let passengerName:string|null=null, ownPassengers:number|null=null;
  for(const line of lines){
    const m=line.match(/^\d{2}\/\d{6}\s+\d{2}-[a-z]{3}-\d{2}\s+(.+?)\s+(\d+)$/i);
    if(m){passengerName=m[1].replace(/\s+REFERENTE.*$/i,'').trim();ownPassengers=Number(m[2]);break;}
  }
  if(!passengerName){
    const idx=lines.findIndex(l=>/NUM NOMINATIVO/i.test(l));
    const m=idx>=0?lines.slice(idx+1,idx+4).join(' ').match(/1\s+([A-ZÀ-Ù' ]+?)(?:\s+2\s+|$)/):null;
    if(m) passengerName=m[1].trim();
  }
  const group=text.match(/(\d+)\s*PASSEGGERI[^\n]*?(\d+)\s*PRATICHE/i);
  const groupPassengers=group?Number(group[1]):null;
  const groupPratiche=group?Number(group[2]):null;
  const groupNote=lines.find(l=>/VIAGGIANO CON/i.test(l))||null;
  const isGroup=!!group||!!groupNote;
  const passengers=groupPassengers||ownPassengers||1;
  // Dettaglio tratte (tabella/programma)
  const legs:GogoLeg[]=[]; const detailRe=/Il\s+(\d{1,2})-([a-z]{3})-(\d{2})\s+(\d+)\s+TRASFERIMENTO\s+([^\n]+)\nDalle\s+(\d{1,2})[:.](\d{2})\s*([^\n]*(?:\n(?!Il\s+\d)[^\n]*){0,2})/gi;
  let dm:any;
  while((dm=detailRe.exec(text))){
    const desc=dm[5].toUpperCase(); const isReturn=/PORTO.*STAZIONE/.test(desc)&&!/STAZIONE.*PORTO/.test(desc.split('PORTO')[0]+'PORTO')?true:/^PORTO/.test(desc.trim());
    const ret=/PORTO DI NAPOLI.*STAZIONE|PORTO NAPOLI.*STAZIONE/.test(desc);
    legs.push({direction:ret?'RETURN':'OUTBOUND',date:iso(2000+Number(dm[3]),MONTHS[dm[2].toLowerCase()],Number(dm[1])),
      time:`${pad(Number(dm[6]))}:${dm[7]}`,
      origin:ret?'Molo Beverello':'Stazione Napoli Centrale',destination:ret?'Stazione Napoli Centrale':'Molo Beverello',
      detail:`${dm[5].trim()} ${dm[8].replace(/\n/g,' ').trim()}`.trim()});
  }
  // Fallback tabella alta
  if(!legs.length){
    const year=Number(text.match(/-(\d{2})\s+\d+\s+TRASFERIMENTO/i)?.[1]||26)+2000;
    for(const line of lines){
      const m=line.match(/^(\d{1,2})-([a-z]{3})\s+(\d{1,2})[:.](\d{2})\s+TRASFERIMENTO\s+(.+)/i); if(!m) continue;
      const ret=/PORTO.*STAZIONE/i.test(m[5]);
      legs.push({direction:ret?'RETURN':'OUTBOUND',date:iso(year,MONTHS[m[2].toLowerCase()],Number(m[1])),time:`${pad(Number(m[3]))}:${m[4]}`,
        origin:ret?'Molo Beverello':'Stazione Napoli Centrale',destination:ret?'Stazione Napoli Centrale':'Molo Beverello',detail:m[5]});
    }
  }
  legs.sort((a,b)=>`${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  // Prezzo PDF prima tratta tabella
  let pdfPricePerLeg:number|null=null;
  const priceM=text.match(/TRASFERIMENTO[^\n]*?(\d+[,.]\d{2})\s+\d+\s+(\d+[,.]\d{2})/i);
  if(priceM) pdfPricePerLeg=Number(priceM[2].replace(',','.'));
  // Note basse con date dd-mm-yy / dd/mm/yy / dd.mm
  const noteLines=lines.filter(l=>/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2}\b/.test(l)&&/(ARRIVO|SNAV|MILANO|BEVERELLO|TRENO)/i.test(l));
  for(const line of noteLines){
    const m=line.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})\b/); if(!m) continue;
    const date=iso(2000+Number(m[3]),Number(m[2]),Number(m[1]));
    const isReturn=/ARRIVO A (NAPOLI )?BEVERELLO|ARRIVO A MOLO BEVERELLO/i.test(line);
    const leg=legs.find(l=>l.direction===(isReturn?'RETURN':'OUTBOUND')); if(!leg) continue;
    if(leg.date!==date) discrepancies.push({field:isReturn?'Data ritorno':'Data andata',tableValue:leg.date,noteValue:date,line});
    const times=[...line.matchAll(/(\d{1,2})[:.](\d{2})/g)].map(x=>`${pad(Number(x[1]))}:${x[2]}`);
    // In nota ritorno il primo orario è arrivo Beverello; in andata arrivo Napoli.
    if(times[0]&&times[0]!==leg.time) discrepancies.push({field:isReturn?'Ora arrivo Beverello':'Ora arrivo Napoli Centrale',tableValue:leg.time,noteValue:times[0],line});
  }
  // Discrepanza SNAV tabella vs note (es. 16:30 vs 16:20)
  const snavTimes=[...text.matchAll(/SNAV(?: DELLE)?\s*(\d{1,2})[:.](\d{2})/gi)].map(x=>`${pad(Number(x[1]))}:${x[2]}`);
  const uniqSnav=[...new Set(snavTimes)];
  // Solo segnala se orari vicini (stesso servizio) e diversi; partenza Casamicciola 09:45 è altro servizio.
  for(let i=0;i<uniqSnav.length;i++) for(let j=i+1;j<uniqSnav.length;j++){
    const a=uniqSnav[i],b=uniqSnav[j]; const diff=Math.abs((Number(a.slice(0,2))*60+Number(a.slice(3)))-(Number(b.slice(0,2))*60+Number(b.slice(3))));
    if(diff>0&&diff<=30) discrepancies.push({field:'Orario SNAV',tableValue:a,noteValue:b,line:'Tabella e note riportano orari SNAV diversi'});
  }
  if(isGroup) warnings.push(`Gruppo unico: ${passengers} passeggeri${groupPratiche?` su ${groupPratiche} pratiche`:''}. Creare una sola pratica Dashboard con totale gruppo a tratta; inserire gli altri nominativi e cellulari nelle note.`);
  if(discrepancies.length) warnings.push('Discrepanze tabella/note: correggi/conferma i valori in anteprima prima di importare.');
  if(!externalRef) warnings.push('Codice pratica non trovato: inseriscilo in anteprima.');
  if(!legs.length) warnings.push('Nessuna tratta riconosciuta: controlla il testo/PDF.');
  const tariff=tariffForPassengers(passengers);
  const notes=[externalRef?`Pratica Gogò ${externalRef}`:'',confirmation?`Conferma ${confirmation}`:'',email?`Email ${email}`:'',
    groupNote||'',...noteLines].filter(Boolean).join('\n');
  return {externalRef,confirmation,passengerName,passengerPhone:phone,passengerEmail:email,passengers,ownPassengers,
    isGroup,groupPassengers,groupPratiche,groupNote,legs,pricePerLeg:tariff.price,tariffExplanation:tariff.explanation,
    pdfPricePerLeg,discrepancies,warnings,notes,rawText:text};
}
