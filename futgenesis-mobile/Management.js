import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet,Alert} from 'react-native';
const euro=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(n);
const labels={pending:'Pendiente',agent_proposed:'Propuesta',accepted_pending_window:'Aceptada, pendiente de ventana'};
const date=d=>d?String(d).slice(0,10):'Disponible';
const tabs=['Club','Liga','Cantera','Mercado'];
function Button({label,action,busy}) {
  return <Pressable accessibilityRole="button" disabled={busy} style={[s.button,busy&&{opacity:.5}]} onPress={action}>
    <Text style={s.buttonText}>{label}</Text></Pressable>;
}
function Metric({label,value}) {return <View style={s.metric}><Text style={s.muted}>{label}</Text><Text style={s.value}>{value}</Text></View>}
export default function Management({data,market,run,busy,close}){
  const [tab,setTab]=useState('Club');
  const {club,payroll,finance,league,academy,offers,game}=data;
  const choose=t=>{setTab(t);if(t==='Mercado'&&!market)run({market:0});};
  return <View style={s.container}>
    <Button label="Volver al vestuario" action={close} busy={busy}/>
    <View style={s.tabs}>{tabs.map(t=><Pressable disabled={busy} accessibilityRole="tab"
      accessibilityState={{selected:t===tab}} key={t} onPress={()=>choose(t)} style={[s.tab,t===tab&&s.active]}>
      <Text style={[s.muted,t===tab&&s.highlight]}>{t}</Text></Pressable>)}</View>
    {tab==='Club'&&<>
      <Text style={s.title}>Finanzas del club</Text>
      <View style={s.tiles}><Metric label="Tesorería" value={euro(club.cash)}/><Metric label="Presupuesto" value={euro(club.budget)}/>
      <Metric label="Nómina jugadores / mes" value={euro(payroll.monthly)}/><Metric label="Jugadores" value={payroll.players}/>
      <Metric label="Aforo" value={club.stadiumCapacity}/><Metric label="Aficionados" value={club.fans}/></View>
      <Text style={s.subtitle}>Últimos movimientos registrados</Text>
      {!finance.length&&<Text style={s.muted}>Aún no hay registros financieros.</Text>}
      {finance.map(f=><View key={f.id} style={s.line}><Text style={s.text}>Semana {f.week}</Text>
        <Text style={s.muted}>{euro(f.income)} ingresos · {euro(f.expenses)} gastos</Text></View>)}
    </>}
    {tab==='Liga'&&<>
      <Text style={s.title}>{league?.name||'Sin liga activa'}</Text>
      {league&&<><Text style={s.muted}>PJ · diferencia de goles · PTS</Text>
        {league.rows.map(r=><View key={r.clubId} style={[s.row,r.clubId===club.id&&s.own]}>
          <Text style={[s.text,{width:27}]}>{r.rank}</Text><Text style={[s.text,{flex:1}]}>{r.club.name}</Text>
          <Text style={[s.muted,{width:29,textAlign:'right'}]}>{r.played}</Text>
          <Text style={[s.muted,{width:33,textAlign:'right'}]}>{r.goalsFor-r.goalsAgainst}</Text>
          <Text style={[s.highlight,{width:35,textAlign:'right'}]}>{r.points}</Text>
        </View>)}</>}
    </>}
    {tab==='Cantera'&&<>
      <Text style={s.title}>Formación de talento</Text>
      {!academy?<Text style={s.muted}>No hay cantera configurada en este club.</Text>:<>
        <View style={s.tiles}><Metric label="Nivel" value={academy.level}/><Metric label="Residencias" value={academy.residences}/>
          <Metric label="Prospectos" value={academy.total+' / '+academy.residences*10}/><Metric label="Presupuesto" value={euro(academy.budget)}/></View>
        <Text style={s.muted}>Próximo juvenil: {date(academy.nextPlayerAt)}</Text>
        <Button label="Incorporar próximo juvenil" busy={busy||game.isLocked||academy.total>=academy.residences*10||
          (!!academy.nextPlayerAt&&new Date(academy.nextPlayerAt)>new Date(game.inGameDate))}
          action={()=>Alert.alert('Incorporar juvenil','Se incorporará un nuevo prospecto y comenzará el plazo para el siguiente.',[
            {text:'Cancelar',style:'cancel'},{text:'Incorporar',onPress:()=>run('nextYouth')}])}/>
        {academy.players.map(p=><View key={p.id} style={s.line}><Text style={s.text}>{p.name} · {p.position}</Text>
          <Text style={s.muted}>{p.age} años · Talento {p.talent} · Potencial {p.potential}</Text></View>)}
        {academy.total>academy.players.length&&<Text style={s.muted}>Mostrando los primeros {academy.players.length} prospectos.</Text>}
      </>}
    </>}
    {tab==='Mercado'&&<>
      <Text style={s.title}>Operaciones de tu club</Text>
      {!offers.length&&<Text style={s.muted}>No hay ofertas activas.</Text>}
      {offers.map(o=><View key={o.id} style={s.line}><Text style={s.text}>{o.player.name} · {euro(o.amount)}</Text>
        <Text style={s.muted}>{o.fromClubId===club.id?'Enviada':'Recibida'} · {labels[o.status]||o.status}</Text></View>)}
      <Text style={s.subtitle}>Jugadores anunciados</Text>
      <Button label="Actualizar anuncios" busy={busy} action={()=>run({market:0})}/>
      {market?.data.map(l=><View key={l.id} style={s.line}><Text style={s.text}>{l.player.name} · {l.player.detailedPosition||l.player.position}</Text>
        <Text style={s.muted}>{l.player.age} años · {l.player.club?.name||'Sin club'} · {l.type==='loan'?'Cesión':'Traspaso'} · {euro(l.price)}</Text></View>)}
      {market&&!market.data.length&&<Text style={s.muted}>No hay anuncios.</Text>}
      {market?.next!=null&&<Button label="Siguiente página" busy={busy} action={()=>run({market:market.next})}/>}
      {market?.after>0&&<Button label="Primera página" busy={busy} action={()=>run({market:0})}/>}
    </>}
    <Button label="Actualizar gestión" action={()=>run('management')} busy={busy}/>
  </View>;
}
const s=StyleSheet.create({
  container:{gap:14},tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},
  tab:{flexGrow:1,paddingVertical:12,paddingHorizontal:9,borderRadius:8,backgroundColor:'#15293c',alignItems:'center'},
  active:{backgroundColor:'#1e493f'},highlight:{color:'#55efbd',fontWeight:'800'},
  title:{fontSize:24,color:'white',fontWeight:'800'},subtitle:{fontSize:19,color:'white',fontWeight:'700'},
  text:{color:'white',fontSize:15},muted:{color:'#adbdcc',fontSize:14},
  tiles:{flexDirection:'row',flexWrap:'wrap',gap:8},metric:{minWidth:'45%',flexGrow:1,padding:12,backgroundColor:'#15293c',borderRadius:10,gap:5},
  value:{color:'white',fontSize:19,fontWeight:'800'},line:{gap:5,padding:12,backgroundColor:'#15293c',borderRadius:10},
  row:{flexDirection:'row',alignItems:'center',gap:5,paddingVertical:10,paddingHorizontal:5,borderBottomWidth:1,borderColor:'#23384a'},
  own:{backgroundColor:'#1e493f',borderRadius:6},button:{backgroundColor:'#22384c',padding:13,borderRadius:10,alignItems:'center'},
  buttonText:{color:'white',fontWeight:'700'}
});
