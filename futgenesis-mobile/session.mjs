// Adaptador fetch para Expo. Instanciar por cuenta con un origen de confianza.
// Guardar el token en SecureStore antes de mostrar la siguiente pantalla.
export function session(origin, saveToken, send = fetch, timeoutMs = 15000) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin) throw Error('Origen HTTPS inválido');
  async function request(path, token, body) {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(), timeoutMs);
    try {
      const response = await send(origin + '/api/' + path, {
        method: body ? 'POST' : 'GET', headers, redirect: 'error', signal:controller.signal,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) throw Object.assign(Error('HTTP ' + response.status), { status: response.status });
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  async function persist(data) {
    if (typeof data.token !== 'string' || !data.token) throw Error('Falta token');
    await saveToken(data.token);
    return data;
  }
  return {
    management(token) { return request("mobile/management", token); },
    market(token,after=0) { return request("mobile/market?after="+encodeURIComponent(after), token); },
    nextYouth(token) { return request("academy/next-player",token,{}); },
    team(token) { return request("mobile/team", token); },
    report(token,matchId) { return request("mobile/report",token,{matchId}); },
    saveLineup(token, data) { return request("mobile/lineup", token, data); },
    async register(username, email, password) {
      return persist(await request("auth/register", null, { username, email, password }));
    },
    me(token) { return request("auth/me", token); },
    async login(username, password) {
      return persist(await request('auth/login', null, { username, password }));
    },
    async clubs(token) {
      const data = await request('onboarding/free-clubs', token);
      if (!Array.isArray(data.clubs)) throw Error('Listado inválido');
      return data.clubs;
    },
    async choose(token, clubId, nationality, personality) {
      const data = await request('onboarding/choose-club', token, { clubId, nationality, personality });
      if (data.manager?.clubId !== clubId || data.club?.id !== clubId) throw Error('Club sin confirmar');
      return persist(data);
    },
  };
}
