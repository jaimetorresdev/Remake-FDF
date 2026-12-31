import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';

const scores={any:'Siempre',winning:'Ganando',drawing:'Empatando',losing:'Perdiendo'};
const controls={construction:'Construcción',destruction:'Recuperación',pressing:'Presión',tempo:'Ritmo',width:'Amplitud'};
const label=p=>p?p.squadNumber+' · '+p.name:'Jugador ausente';
function Button({title,active,onPress,disabled}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[s.button,active&&s.active,disabled&&{opacity:0.4}]}>
    <Text style={s.text}>{title}</Text>
  </Pressable>;
}
function Rule({rule,update,remove,chosen,bench}) {
  const [picker,setPicker]=useState(null);
  const out=chosen.find(p=>p.id===rule.outId);
  const subs=bench.filter(p=>p.keeper===out?.keeper);
  const incoming=subs.find(p=>p.id===rule.inId);
  return <View style={s.card}>
    <Text style={s.title}>{scores[rule.condition]} · {rule.fromMin}′ – {rule.toMin}′</Text>
    <View style={s.row}>{Object.entries(scores).map(([key,title])=>
      <Button key={key} active={rule.condition===key} title={title} onPress={()=>update({condition:key})}/>)}</View>
    <View style={s.row}>{[45,55,60,65,70,75,80,85].map(n=>
      <Button key={n} title={n+'′'} active={rule.fromMin===n} onPress={()=>update({fromMin:n,toMin:90})}/>)}</View>
    <Button title={'Sale   '+label(out)} onPress={()=>setPicker(picker==='outId'?null:'outId')}/>
    <Button title={'Entra   '+label(incoming)} onPress={()=>setPicker(picker==='inId'?null:'inId')}/>
    {picker&&<View style={s.row}>{(picker==='outId'?chosen:subs).map(p=>
      <Button key={p.id} title={label(p)} active={rule[picker]===p.id}
        onPress={()=>{update({[picker]:p.id});setPicker(null)}}/>)}</View>}
    <Button title="Eliminar cambio" onPress={remove}/>
  </View>;
}

export default function Board({match,plan,setPlan,chosen,players,valid,save,busy}) {
  const update=patch=>setPlan(old=>({...old,...patch}));
  const bench=players.filter(p=>!p.unavailable&&!chosen.includes(p));
  const rules=plan.subs??[];
  const used=rules.flatMap(r=>[r.outId,r.inId]);
  const available=bench.filter(p=>!used.includes(p.id));
  const off=chosen.find(p=>!used.includes(p.id)&&available.some(q=>q.keeper===p.keeper));
  const on=available.find(p=>p.keeper===off?.keeper);
  const ok=used.length===new Set(used).size&&rules.every(r=>chosen.some(p=>p.id===r.outId&&
    bench.some(q=>q.id===r.inId&&q.keeper===p.keeper)));
  const known=match.formations.includes(plan.formation);
  const counts=known?plan.formation.split('-').map(Number):[];
  const order=['DEF','MED','DEL'];
  const field=chosen.filter(p=>!p.keeper).sort((a,b)=>order.indexOf(a.position)-order.indexOf(b.position));
  let start=0;
  const lines=counts.map(n=>{const row=field.slice(start,start+n);start+=n;return row});
  return <>
    <Text style={s.title}>Jornada {match.matchday.number} · {match.homeClub.name} – {match.awayClub.name}</Text>
    <View style={s.row}>{match.formations.map(f=>
      <Button key={f} title={f} active={plan.formation===f} onPress={()=>update({formation:f})}/>)}</View>
    {!known?<Text style={s.text}>Sistema actual {plan.formation}. Elige uno compatible para editar.</Text>:
      <View style={s.pitch}>
        <View style={s.half}/><View style={s.circle}/>
        {[...lines.reverse(),chosen.filter(p=>p.keeper)].map((line,i)=>
          <View key={i} style={s.line}>{line.map(p=><View key={p.id} style={s.player}>
            <View style={s.shirt}><Text style={{fontWeight:'900'}}>{p.squadNumber}</Text></View>
            <Text numberOfLines={1} style={s.name}>{p.name}</Text>
          </View>)}</View>)}
      </View>}
    <Text style={s.text}>Distribución orientativa por posición. Edita los titulares en Once.</Text>
    {Object.entries(controls).map(([key,title])=><View key={key} style={s.line}>
      <Button title="− 5" onPress={()=>update({[key]:Math.max(0,plan[key]-5)})}/>
      <Text style={s.text}>{title} · {plan[key]}</Text>
      <Button title="+ 5" onPress={()=>update({[key]:Math.min(100,plan[key]+5)})}/>
    </View>)}
    <Text style={s.title}>Cambios por marcador</Text>
    {plan.subs===null?<Text style={s.text}>Se conservarán las reglas avanzadas existentes.</Text>:<>
      <Text style={s.text}>Elige el minuto inicial. El cambio se activa si se cumple la condición hasta el 90′.</Text>
      {rules.map((r,i)=><Rule key={i} rule={r} chosen={chosen} bench={bench}
        update={patch=>update({subs:rules.map((v,j)=>j===i?{...v,...patch}:v)})}
        remove={()=>update({subs:rules.filter((_,j)=>j!==i)})}/>)}
      <Button title={'Añadir cambio · '+rules.length+'/3'} disabled={!off||!on||rules.length>=3}
        onPress={()=>update({subs:[...rules,{fromMin:65,toMin:90,condition:'any',outId:off.id,inId:on.id}]})}/>
    </>}
    {!ok&&<Text style={s.text}>Revisa los cambios. Los jugadores deben estar disponibles y no repetirse.</Text>}
    {!valid&&<Text style={s.text}>Completa un once válido antes de guardar.</Text>}
    <Text style={s.text}>El once se aplica al equipo y la táctica solo a este partido de liga.</Text>
    <Button title="Guardar once y plan" active disabled={!known||!valid||!ok||busy} onPress={save}/>
    <Button title="Restablecer plan" onPress={()=>setPlan(match.plan)}/>
  </>;
}
const s=StyleSheet.create({
  row:{flexDirection:'row',flexWrap:'wrap',gap:6},line:{flexDirection:'row',alignItems:'center',justifyContent:'space-around'},
  button:{backgroundColor:'#223951',paddingHorizontal:13,paddingVertical:13,borderRadius:12},
  active:{backgroundColor:'#12644e'},text:{color:'#e4edf7',fontSize:15},title:{color:'#6ff3cd',fontWeight:'800',fontSize:16},
  card:{padding:12,borderRadius:16,gap:10,backgroundColor:'#152a40'},
  pitch:{height:370,justifyContent:'space-around',backgroundColor:'#0b473e',borderWidth:1,borderColor:'#5caa93',borderRadius:12},
  half:{position:'absolute',top:'50%',width:'100%',borderTopWidth:1,borderColor:'#448675'},
  circle:{position:'absolute',alignSelf:'center',top:139,width:90,height:90,borderRadius:45,borderWidth:1,borderColor:'#448675'},
  player:{alignItems:'center',flex:1,paddingHorizontal:3},name:{color:'white',fontSize:12,fontWeight:'600'},
  shirt:{alignItems:'center',justifyContent:'center',backgroundColor:'#acffe0',width:31,height:31,borderRadius:16,marginBottom:4}
});
