import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';

export default function Report({data,close}){
  const events=data.timeline;
  const [cursor,setCursor]=useState(0);
  const end=cursor>=events.length;
  const e=events[cursor];
  const labels={possession:'Posesión (%)',shots:'Tiros',shotsOnTarget:'A puerta',corners:'Córneres',fouls:'Faltas',yellowCards:'Amarillas',redCards:'Rojas'};
  const btn=(title,fn)=><Pressable accessibilityRole="button" onPress={fn} style={s.btn}><Text style={s.text}>{title}</Text></Pressable>;
  return <View style={s.card}>
    <Text style={s.title}>{data.homeClub.name} — {data.awayClub.name}</Text>
    {end?<><Text style={s.score}>{data.homeGoals??'–'} : {data.awayGoals??'–'}</Text>
      {!events.length&&<Text style={s.text}>Crónica archivada. Solo disponible el resultado.</Text>}
      {Object.entries(labels).filter(([k])=>data.homeStats[k]!=null&&data.awayStats[k]!=null).map(([k,label])=>
        <View key={k} style={s.row}><Text style={s.text}>{data.homeStats[k]}</Text><Text style={s.text}>{label}</Text><Text style={s.text}>{data.awayStats[k]}</Text></View>)}
    </>:<>
      <Text style={s.score}>{e.minute}′</Text>
      <Text style={s.text}>{e.text}</Text>
      <Text style={s.meta}>Jugada {cursor+1} de {events.length}</Text>
      {btn('Siguiente',()=>setCursor(v=>Math.min(events.length,v+1)))}
      {cursor>0&&btn('Anterior',()=>setCursor(v=>Math.max(0,v-1)))}
      {btn('Ir al resultado',()=>setCursor(events.length))}
    </>}
    {end&&events.length>0&&btn('Repetir',()=>setCursor(0))}
    {btn('Volver a mi club',close)}
  </View>;
}
const s=StyleSheet.create({card:{gap:14,padding:16,backgroundColor:'#14283c',borderRadius:16},title:{color:'#68efc1',fontWeight:'800',fontSize:18},
  text:{color:'white',fontSize:16},meta:{color:'#b8cddd'},row:{flexDirection:'row',justifyContent:'space-between'},score:{fontSize:42,color:'white',fontWeight:'900',textAlign:'center'},btn:{backgroundColor:'#235349',padding:14,borderRadius:12,alignItems:'center'}});
