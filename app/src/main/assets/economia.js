'use strict';
/* Estimaciones económicas de compra. Todo valor por defecto es un SUPUESTO editable, no un dato verificado:
   los tipos autonómicos, tramos y bonificaciones cambian cada año y dependen del comprador. */
const Economia=(()=>{
  const ccaa={AND:'Andalucía',ARA:'Aragón',AST:'Asturias',IB:'Illes Balears',CAN:'Canarias',CANT:'Cantabria',CLM:'Castilla-La Mancha',
    CYL:'Castilla y León',CAT:'Cataluña',CV:'Comunitat Valenciana',EXT:'Extremadura',GAL:'Galicia',MAD:'Comunidad de Madrid',
    MUR:'Región de Murcia',NAV:'Navarra',PV:'País Vasco',RIO:'La Rioja',CEU:'Ceuta',MEL:'Melilla'};
  const byProvince=['','PV','CLM','CV','AND','CYL','EXT','IB','CAT','CYL','EXT','AND','CV','CLM','AND','GAL','CLM','CAT','AND','CLM','PV',
    'AND','ARA','AND','CYL','CAT','RIO','GAL','MAD','AND','MUR','NAV','GAL','AST','CYL','CAN','GAL','CYL','CAN','CANT','CYL',
    'AND','CYL','CAT','ARA','CLM','CV','CYL','PV','CYL','ARA','CEU','MEL'];
  const region=code=>byProvince[Number(code)]||'';
  // Tipo general orientativo del ITP en segunda mano, referencia interna de la app sin verificar en cada boletín.
  const itpDefault={AND:7,ARA:8,AST:8,IB:8,CAN:6.5,CANT:9,CLM:9,CYL:8,CAT:10,CV:10,EXT:8,GAL:7,MAD:6,MUR:7.75,NAV:6,PV:4,RIO:7,CEU:6,MEL:6};
  const defaults={price:0,surface:0,isNew:false,region:'',itp:8,iva:10,ajd:1.5,notary:0.25,registry:0.15,agency:350,appraisal:400,
    savings:0,rate:3,years:30,income:0};
  function payment(principal,ratePct,years){
    const n=Math.round(years*12),r=ratePct/1200;
    if(!(principal>0)||!(n>0))return 0;
    return r===0?principal/n:principal*r/(1-Math.pow(1+r,-n));
  }
  function estimate(input){
    const p={...defaults,...input},price=Math.max(0,+p.price||0),w=[];
    const taxes=p.isNew?price*(p.iva+p.ajd)/100:price*p.itp/100;
    const notary=Math.max(600,price*p.notary/100),registry=Math.max(400,price*p.registry/100);
    const principalRaw=Math.max(0,price+taxes+notary+registry+p.agency-p.savings);
    const mortgage=principalRaw>0;
    const fees=notary+registry+p.agency+(mortgage?p.appraisal:0);
    const principal=Math.max(0,price+taxes+fees-p.savings);
    const monthly=payment(principal,p.rate,p.years),total=monthly*Math.round(p.years*12);
    const interest=Math.max(0,total-principal),ltv=price?principal/price:0;
    if(mortgage&&ltv>0.8)w.push('El préstamo supera el 80 % del precio: muchas entidades solo financian hasta ese porcentaje de la vivienda habitual.');
    if(price&&p.savings<taxes+fees)w.push('Los ahorros no cubren impuestos y gastos: suelen pagarse con fondos propios.');
    const effort=p.income>0?monthly/p.income:null;
    if(effort!=null&&effort>0.35)w.push('La cuota supera el 35 % de los ingresos netos, umbral orientativo habitual en el sector.');
    return {price,taxes,taxName:p.isNew?'IVA '+p.iva+' % + AJD '+p.ajd+' %':'ITP '+p.itp+' %',notary,registry,agency:p.agency,
      appraisal:mortgage?p.appraisal:0,fees,upfront:Math.min(p.savings,price+taxes+fees),principal,monthly,total,interest,ltv,effort,
      perM2:p.surface>0&&price?price/p.surface:null,warnings:w};
  }
  const euro=v=>v==null||!Number.isFinite(v)?'—':Math.round(v).toLocaleString('es-ES')+' €';
  return {ccaa,region,itpDefault,defaults,payment,estimate,euro};
})();
if(typeof module!=='undefined')module.exports=Economia;
