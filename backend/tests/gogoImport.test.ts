import {test,expect,describe} from 'vitest';
import {parseGogoText,tariffForPassengers} from '../src/services/gogoImportService';
const s1=`CONFERMA D'ORDINE n. 010001 Data 16-dic-26
PRATICA DATA 1° BENEFICIARIO NS REFERENTE PAX
26/000001 16-dic-26 ROSSI MARIA  REFERENTE A 1
03-gen 14:53 TRASFERIMENTO STAZIONE NAPOLI - PORTO NAPOLI BEVERELLO 9,00 1 9,00
17-gen 10:50 TRASFERIMENTO PORTO DI NAPOLI BEVERELLO - STAZIONE NAPOLI 9,00 1 9,00
NUM NOMINATIVO
1 ROSSI MARIA
Il 03-gen-27 1 TRASFERIMENTO STAZIONE NAPOLI - PORTO NAPOLI BEVERELLO
Dalle 14:53 da: MILANO CLE ALLE ORE 10:14 a: NAPOLI CLE ALLE ORE 14:53
dest: X MOLO BEVERELLO X SNAV DELLE 16:20
Il 17-gen-27 1 TRASFERIMENTO PORTO DI NAPOLI BEVERELLO - STAZIONE NAPOLI
Dalle 10:50 da: NAPOLI BEVERELLO a: NAPOLI CLE
MARIA ROSSI
3000000001
maria.rossi@example.com
03-01-27 ARRIVO DA MILANO CLE ALLE 14:53 PER MOLO BEVERELLO PER SNAV DELLE 16:20
17-01-27 ARRIVO A MOLO BEVERELLO ALLE 10:50 CA PER NAPOLI CLE PER TRENO ORE 12:15`;
const s2=`CONFERMA D'ORDINE n. 010002
26/000002 23-ott-26 VERDI ANNA  REFERENTE B 9
29-dic 14:53 TRASFERIMENTO STAZIONE NAPOLI - PORTO NAPOLI 18,00 2 36,00
02-gen 08:15 TRASFERIMENTO PORTO DI NAPOLI - STAZIONE NAPOLI 18,00 2 36,00
Il 29-dic-26 2 TRASFERIMENTO STAZIONE NAPOLI - PORTO NAPOLI ck-in: 14:53
Dalle 14:53 da: STAZIONE NAPOLI a: PORTO DI NAPOLI
dest: MOLO BEVERELLO PER SNAV 16.20
Il 02-gen-27 2 TRASFERIMENTO PORTO DI NAPOLI - STAZIONE NAPOLI ck-in: 08:15
Dalle 08:15 prov: MOLO BEVERELLO CON SNAV DA CAS. 07:10
da: MOLO BEVERELLO a: STAZIONE NAPOLI CENTRALE
ANNA VERDI
anna.verdi@example.com
3000000002`;
const s3=s1.replaceAll('010001','010003').replaceAll('26/000001','26/000003')
 .replace('03-gen-27','07-feb-27').replace('17-gen-27','14-feb-27')
 .replace('03-01-27','07-02-27').replace('17-01-27 ARRIVO','17-02-27 ARRIVO');
describe('Gogo parser',()=>{
 test('standard Beverello arrival + tariff',()=>{const p=parseGogoText(s1);expect(p.externalRef).toBe('26/000001');
  expect(p.legs).toHaveLength(2);expect(p.legs[1]).toMatchObject({direction:'RETURN',date:'2027-01-17',time:'10:50',origin:'Molo Beverello'});
  expect(p.pricePerLeg).toBe(18);expect(p.discrepancies).toHaveLength(0);expect(p.passengerEmail).toContain('@');});
 test('9 pax tariff 23+18 not PDF 36',()=>{const p=parseGogoText(s2);expect(p.passengers).toBe(9);expect(p.pricePerLeg).toBe(41);
  expect(p.tariffExplanation).toContain('23 + 18');expect(p.legs[1].time).toBe('08:15');});
 test('discrepancy return date',()=>{const p=parseGogoText(s3);expect(p.discrepancies.some((d:any)=>d.field==='Data ritorno')).toBe(true);});
 test('group single pratica 7 pax 23',()=>{const p=parseGogoText(s1+'\nN.B. VIAGGIANO CON ALTRI\n7 PASSEGGERI 23EURO (4 PRATICHE DIVERSE)');
  expect(p.isGroup).toBe(true);expect(p.passengers).toBe(7);expect(p.pricePerLeg).toBe(23);});
 test('tariffs',()=>{expect(tariffForPassengers(4).price).toBe(18);expect(tariffForPassengers(6).price).toBe(23);
  expect(tariffForPassengers(7).price).toBe(23);expect(tariffForPassengers(9).price).toBe(41);});
});
