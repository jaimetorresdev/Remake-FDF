import React, {useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';

import Board from './Board';
export default function Team({data,busy,save}) {
  const {game,club,players,match}=data;
  const [plan,setPlan]=useState(match?.plan);
  const previous=players.filter(p=>p.isStarter).map(p=>p.id);
  const [ids,setIds]=useState(previous);
  const [tab,setTab]=useState('Club');
  const [filter,setFilter]=useState('Todos');
  const chosen=players.filter(p=>ids.includes(p.id));
  const valid=chosen.length===11 && chosen.filter(p=>p.keeper).length===1 && !chosen.some(p=>p.unavailable);
  const changed=chosen.map(p=>p.id).join()!==previous.join();
  const home=match?.homeClub.id===club.id;
  const options=(items,current,select)=><View style={s.row}>{items.map(item=>
    <Pressable key={item} accessibilityRole="button" accessibilityState={{selected:item===current}}
      onPress={()=>select(item)} style={[s.pill,current===item&&s.active]}>
      <Text style={s.label}>{item}</Text>
    </Pressable>)}</View>;
  return <>
    {options(['Club','Plantilla','Once','Pizarra','Partidos'],tab,setTab)}
    {tab==='Partidos'?<>
      <Text style={s.kicker}>ÚLTIMOS PARTIDOS</Text>
      {!data.recent?.length&&<Text style={s.label}>Todavía no hay resultados.</Text>}
      {data.recent?.map(m=><View key={m.id} style={s.card}>
        <Text style={s.label}>{m.homeClub.name} – {m.awayClub.name}</Text>
        <Text style={s.meta}>{m.matchday?.competition.name??'Partido'} · {m.matchday?.number??'–'}</Text>
        <Pressable disabled={busy} style={s.pill} onPress={()=>save({reportId:m.id})}>
          <Text style={s.label}>Ver partido</Text>
        </Pressable>
      </View>)}
    </>:tab==='Pizarra'?(match?<Board match={match} plan={plan} setPlan={setPlan} chosen={chosen}
      players={players} valid={valid} busy={busy||game.isLocked}
      save={edited=>save({clubId:club.id,gameId:game.id,turn:game.turn,previous,starters:ids,plan:edited})}/>:
      <Text style={s.label}>Sin partido de liga programado.</Text>):tab==='Club'?<>
      <View style={s.card}>
        <Text style={s.kicker}>SEMANA {game.seasonWeek}   ·   TURNO {game.turn}</Text>
        <Text style={s.big}>{club.city}</Text>
        <Text style={s.label}>{club.fans.toLocaleString('es-ES')} aficionados</Text>
        <Text style={s.label}>Caja   {Math.round(club.cash).toLocaleString('es-ES')} €</Text>
        <Text style={s.label}>{game.isLocked?'Turno en curso':game.nextTickAt?
          'Próximo turno · '+new Date(game.nextTickAt).toLocaleString('es-ES'):'Horario pendiente'}</Text>
      </View>
      <View style={s.card}>
        <Text style={s.kicker}>PRÓXIMO PARTIDO DE LIGA</Text>
        {match?<><Text style={s.big}>{home?match.awayClub.name:match.homeClub.name}</Text>
          <Text style={s.label}>{home?'En casa':'Fuera'} · {match.matchday.competition.name} · J{match.matchday.number}</Text>
        </>:<Text style={s.label}>Sin partido programado</Text>}
      </View>
      <Text style={s.label}>{players.filter(p=>!p.unavailable).length} disponibles de {players.length} · {previous.length} titulares guardados</Text>
    </>:<>
      {tab==='Once'&&<>
        <Text style={s.kicker}>{ids.length}/11 · {chosen.filter(p=>p.keeper).length} PORTEROS</Text>
        <Text style={s.label}>{game.isLocked?'Turno en curso. Actualiza al terminar.':
          valid?changed?'Cambios sin guardar':'Once actual':'Selecciona un portero y diez jugadores de campo disponibles.'}</Text>
        <View style={s.row}>
          <Pressable accessibilityRole="button" disabled={!valid||!changed||busy||game.isLocked}
            style={[s.pill,s.active,(!valid||!changed||busy||game.isLocked)&&s.dim]}
            onPress={()=>save({clubId:club.id,gameId:game.id,turn:game.turn,previous,starters:ids})}>
            <Text style={s.label}>Guardar once</Text>
          </Pressable>
          <Pressable style={s.pill} disabled={busy} onPress={()=>setIds(previous)}><Text style={s.label}>Deshacer</Text></Pressable>
        </View>
      </>}
      {options(['Todos',...new Set(players.map(p=>p.position))],filter,setFilter)}
      {!players.length&&<Text style={s.label}>La plantilla está vacía.</Text>}
      {players.filter(p=>filter==='Todos'||p.position===filter).map(p=>{
        const on=ids.includes(p.id);
        const disabled=busy||game.isLocked||(!on&&(!!p.unavailable||ids.length>=11));
        return <Pressable key={p.id} disabled={tab!=='Once'||disabled}
          accessibilityRole={tab==='Once'?'checkbox':'text'} accessibilityState={{checked:on}}
          onPress={()=>setIds(old=>old.includes(p.id)?old.filter(i=>i!==p.id):[...old,p.id])}
          style={[s.card,on&&s.active]}>
          <Text style={s.label}>{on?'✓  ':''}{p.squadNumber??'–'} · {p.name} · {p.detailedPosition||p.position}</Text>
          <Text style={s.meta}>{p.age} años   ·   Forma {p.fitness}   ·   Moral {p.morale}</Text>
          {!!p.unavailable&&<Text style={s.warning}>{p.unavailable}</Text>}
        </Pressable>;
      })}
    </>}
  </>;
}
const s=StyleSheet.create({
  row:{flexDirection:'row',flexWrap:'wrap',gap:6},
  card:{padding:16,borderRadius:16,backgroundColor:'#14283c',gap:8},
  pill:{paddingHorizontal:13,paddingVertical:13,backgroundColor:'#23384c',borderRadius:16},
  active:{backgroundColor:'#105344'},dim:{opacity:0.45},
  kicker:{color:'#63efc4',fontSize:13,fontWeight:'800',letterSpacing:1},
  big:{color:'white',fontSize:25,fontWeight:'800'},label:{color:'white',fontWeight:'600',fontSize:15},
  meta:{color:'#c1d4e4'},warning:{color:'#ffbb96'}
});
