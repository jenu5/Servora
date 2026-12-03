// Deliberately fictitious creditor with clearing number 00000. Preview only.
function appendTestSlip(pdf,regular,bold,number,cents){
  const iban='CH0900000000000000001';
  const message='TEST '+number+' - NICHT BEZAHLEN';
  const fields=['SPC','0200','1',iban,'S','PKS Demo AG','Musterstrasse','10','8000','Zuerich','CH',
    ...Array(7).fill(''),(cents/100).toFixed(2),'CHF','S','Cafe Muster AG','Beispielweg','8','8953','Dietikon','CH','NON','',message,'EPD'];
  const code=new PKSTestQR(-1,0); // smallest fitting version, correction level M
  code.addData(fields.join('\r\n'));code.make();
  const mm=72/25.4;
  const page=pdf.addPage([210*mm,297*mm]);
  const write=(value,x,y,size=10,font=regular)=>page.drawText(value,{x:x*mm,y:y*mm,size,font});
  const label=(value,x,y)=>write(value,x,y,8,bold);
  const rect=(x,y,w,h,gray)=>page.drawRectangle({x:x*mm,y:y*mm,width:w*mm,height:h*mm,color:PDFLib.rgb(gray,gray,gray)});
  write('QR-Testbeleg',15,266,22,bold);
  write('Nur zum Scannen - nicht bezahlen.',15,254,14,bold);
  write('Fiktive Bank- und Adressdaten. Rechnung '+number,15,243);
  write('Abtrennen vor der Einzahlung',140,107,8);
  for(const [x1,y1,x2,y2] of [[0,105,210,105],[62,0,62,105]])page.drawLine({start:{x:x1*mm,y:y1*mm},end:{x:x2*mm,y:y2*mm},thickness:.5,dashArray:[2,2]});
  write('Empfangsschein',5,96,11,bold);write('Zahlteil',67,96,11,bold);
  const grouped=iban.match(/.{1,4}/g).join(' ');
  for(const [x,y,size] of [[5,89,8],[118,96,10]]){
    label('Konto / Zahlbar an',x,y);
    [grouped,'PKS Demo AG','Musterstrasse 10','8000 Zuerich'].forEach((s,i)=>write(s,x,y-5-4*i,size));
    if(x===118){label('Zusätzliche Informationen',x,y-25);write(message,x,y-30,9);}
    const start=y-(x===118?40:26);
    label('Zahlbar durch',x,start);
    ['Cafe Muster AG','Beispielweg 8','8953 Dietikon'].forEach((s,i)=>write(s,x,start-5-4*i,size));
  }
  for(const x of [5,67]){
    label('Währung',x,29);label('Betrag',x+16,29);write('CHF',x,23);write(fields[18],x+16,23);
  }
  label('Annahmestelle',34,14);
  const n=code.getModuleCount(),unit=46/n;
  for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(code.isDark(row,col))rect(67+col*unit,39+(n-1-row)*unit,unit+.006,unit+.006,0);
  rect(86.5,58.5,7,7,1);rect(86.85,58.85,6.3,6.3,0);rect(89.4,60,1.2,4,1);rect(88,61.4,4,1.2,1);
}
