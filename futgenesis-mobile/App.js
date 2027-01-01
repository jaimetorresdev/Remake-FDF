import React, {useEffect, useRef, useState} from 'react';
import {ScrollView, Text, TextInput, Pressable, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import * as vault from 'expo-secure-store';
import {session} from './session.mjs';

import Team from './Team';
import Report from './Report';
import Management from './Management';
const origin = process.env.EXPO_PUBLIC_API_ORIGIN;
const key = 'futgenesis.v1';
function Manager() {
  const [report,setReport]=useState(null);
  const [management,setManagement]=useState(null);
  const [market,setMarket]=useState(null);
  const [team,setTeam] = useState(null);
  const [notice,setNotice] = useState("");
  const [profile,setProfile] = useState(null);
  const [clubs,setClubs] = useState([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [signup,setSignup] = useState(false);
  const [form,setForm] = useState({});
  const lock = useRef(false);
  const field = (name,label,secret=false) => <TextInput style={s.input} accessibilityLabel={label}
    placeholder={label} placeholderTextColor="#94a7ba" autoCapitalize="none" autoCorrect={false}
    secureTextEntry={secret} editable={!busy} value={form[name]||''}
    onChangeText={value=>setForm(old=>({...old,[name]:value}))}/>;
  const button = (label,action,minor=false) => <Pressable disabled={busy}
    accessibilityRole="button" onPress={()=>run(action)} style={[s.button,minor&&s.secondary]}>
    <Text style={{fontWeight:'800',color:minor?'white':'#051e19'}}>{label}</Text></Pressable>;
  async function reset() {
    await vault.deleteItemAsync(key);
    setForm({}); setManagement(null); setMarket(null); setReport(null); setTeam(null); setProfile(null); setClubs([]);
  }
  async function run(action) {
    if(lock.current) return;
    lock.current=true; setNotice(""); setBusy(true); setError('');
    try {
      if(action==='logout') return await reset();
      if(!origin) throw Error('config');
      let saved=JSON.parse(await vault.getItemAsync(key)||'null');
      let token=saved?.origin===origin?saved.token:null;
      const api=session(origin,async value=>{
        await vault.setItemAsync(key,JSON.stringify({origin,token:value}));
        token=value;
      });
      if(action==='login'){
        const name=(form.name||'').trim();
        if(signup) await api.register(name,(form.email||'').trim(),form.password||'');
        else await api.login(name,form.password||'');
        setForm({});
      }
      if(!token) return;
      if(typeof action==='number'){
        await api.choose(token,action,(form.country||'').trim(),(form.personality||'').trim());
        setForm({});
      }
      if(action==='management'||action==='nextYouth') {
        if(action==='nextYouth') await api.nextYouth(token);
        setManagement(await api.management(token));
        if(action==='nextYouth') setNotice('Juvenil incorporado.');
        return;
      }
      if(Number.isInteger(action?.market)) {setMarket({...await api.market(token,action.market),after:action.market});return;}
      setManagement(null);setMarket(null);
      if(action?.reportId) {setReport(await api.report(token,action.reportId));return;}
      setReport(null);
      if(action?.starters) await api.saveLineup(token,action);
      const user=await api.me(token);
      setProfile(user);
      setTeam(null);
      if(user.manager?.clubId) {
        const updated=await api.team(token);
        setTeam(updated);
        if(action?.starters) setNotice(action.plan?'Once y plan de partido guardados.':'Once guardado y actualizado.');
      }
      setClubs([]);
      if(!user.manager?.clubId) setClubs(await api.clubs(token));
    } catch(e) {
      if(e.status===401) await reset();
      if(typeof action==='number') setClubs([]);
      if(action?.starters) setTeam(null);
      if(action==='nextYouth'&&e.status!==401) setManagement(null);
      setError(action?.starters && e.status!==401 ? ({
        403:'El club asignado ha cambiado. Actualiza el perfil.',
        409:'Turno en curso o plan modificado. Actualiza el equipo.',
        422:'Revisa titulares y cambios. Actualiza la plantilla.'
      })[e.status]||'Guardado sin confirmar. Actualiza el equipo antes de repetir.' : !origin?'Falta configurar EXPO_PUBLIC_API_ORIGIN.':({
        400:'Revisa los campos. La contraseña de registro requiere 8 caracteres.',
        401:'Vuelve a iniciar sesión y comprueba tus datos.',
        403:'El club requiere más prestigio.',
        409:action==='login'?'Usuario o correo ocupado.':'Club ocupado. Actualiza la lista.',
        429:'Demasiados intentos. Espera unos minutos.'
      })[e.status]||'No se pudo confirmar la operación. Actualiza antes de repetir.');
    } finally {lock.current=false;setBusy(false);}
  }
  useEffect(()=>{void run('refresh')},[]);
  const m=profile?.manager;
  return <SafeAreaView style={{flex:1,backgroundColor:'#091726'}}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
      <Text style={s.brand}>FUTGENESIS   /   01</Text>
      <Text style={s.title}>{!profile?signup?'Crea tu cuenta':'Entra al vestuario':m?.clubId?team?.club.name||'Tu carrera':'Elige tu club'}</Text>
      {busy&&<Text style={s.text}>Consultando al servidor…</Text>}
      {!!error&&<Text accessibilityRole="alert" style={{color:'#ffbb96'}}>{error}</Text>}
      {!profile?<>{field('name','Usuario')}{signup&&field('email','Correo electrónico')}
        {field('password','Contraseña',true)}
        {button(signup?'Registrarme':'Entrar','login')}
        <Pressable disabled={busy} onPress={()=>{setSignup(!signup);setForm({});setError('')}}>
          <Text style={s.text}>{signup?'Ya tengo cuenta':'Crear una cuenta'}</Text></Pressable>
        {!!error&&button('Recuperar sesión','refresh',true)}
      </>:<>
        <Text style={s.text}>{m?.name} · Prestigio {m?.prestige}</Text>
        {m?.clubId?<>{!!notice&&<Text style={s.brand}>{notice}</Text>}
          {management?<Management data={management} market={market} run={run} busy={busy} close={()=>{setManagement(null);setMarket(null)}}/>:report?<Report data={report} close={()=>setReport(null)}/>:team&&<Team data={team} busy={busy} save={run}/>}
          {!management&&!report&&team&&button('Gestión del club','management',true)}</>:<>
          {field('country','Nacionalidad')}{field('personality','Personalidad permanente')}
          {!busy&&!error&&!clubs.length&&<Text style={s.text}>Sin vacantes disponibles.</Text>}
          {clubs.map(c=><View key={c.id} style={s.card}>
            <Text style={s.text}>{c.name} · {c.league?.name}</Text>
            <Text style={s.text}>{c.city} · {c.fans} aficionados</Text>
            {button('Firmar con '+c.shortName,c.id)}
          </View>)}
        </>}
        {button('Actualizar','refresh',true)}{button('Cerrar sesión','logout',true)}
      </>}
    </ScrollView>
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><Manager/></SafeAreaProvider>}
const s=StyleSheet.create({
  page:{padding:24,gap:16,paddingTop:52},brand:{color:'#55efbd',letterSpacing:2,fontWeight:'900'},
  title:{fontSize:35,fontWeight:'800',color:'white',marginBottom:16},text:{color:'#e4edf7',fontSize:17},
  input:{backgroundColor:'#15293c',color:'white',padding:16,borderRadius:12,fontSize:17},
  button:{backgroundColor:'#55efbd',padding:17,borderRadius:12,alignItems:'center'},
  secondary:{backgroundColor:'#22384c'},card:{gap:12,backgroundColor:'#132839',padding:16,borderRadius:16}
});
