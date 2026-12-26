import {mount,record} from './premium.js?v=090';
let premium,film=[],best=[],replayAt=null,seenEvent=0,priority=0,tail=0,lastSample=-100,reviewCourt,reviewClock=0;
import {sideLabel} from './themes.js?v=082';
import {createGame,clamp,emptyInput} from './engine.js?v=082';
import {FEATURED,DEMO_LEADERS,ROLE_LABELS} from './featured.js?v=082';
import {configureAthletes,makeAthleteRenderer} from './athletes.js?v=082';
import {makeCourt} from './court.js?v=090';

const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const league=await fetch('/league.json').then(r=>{if(!r.ok)throw Error('The league roster could not load. Reload this page.');return r.json();});
// The catalogue remains the source of truth. Only reviewed artwork is selectable.
const availableIds=new Set(FEATURED.map(p=>p.id));
for(const t of league.teams)t.players=t.players.filter(p=>availableIds.has(p.id));
configureAthletes(league);
for(const role of ['G','F','C']){const el=$('leader'+role);el.innerHTML='<option value="">Nobody</option>'+FEATURED.filter(p=>p.role===role).map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');el.value=DEMO_LEADERS[role];}
function chosenLeaders(){return Object.fromEntries(['G','F','C'].map(r=>[r,$('leader'+r).value||null]));}
$('modeInput').addEventListener?.('change',()=>{const real=$('modeInput').value==='week';$('fireModeNote').textContent=real?'Select the actual weekly positional winners and confirm them. No selection means no opening fire bonus.':'DEMO PICKS · These are test fire leaders, not current weekly results.';$('leadersConfirmLabel').hidden=!real;if(real)for(const r of ['G','F','C'])$('leader'+r).value='';});
let session=null,room=null,ws=null,snapshot=null,practice=null,practiceTeams=null,selected=[],statDraft={},ready=false,gameVisible=false,pausedReason='',localExit=false,away=false,eventSeq=0,events=[],control=emptyInput(),lastSent=0,lastSnapshotAt=0,lastMessageAt=0,lastPing=0,latency=0,retryTimer=null,manualLeave=false,toastTimer=null,soundOn=false,audio=null,joyPointer=null,shotPointer=null,boostPointer=null,lastDraw=null;
const storeKey='fantasy-dual-room-v02';
const invited=(new URLSearchParams(location.search).get('duel')||'').toUpperCase();
const hasInvite=/^[A-F0-9]{20}$/.test(invited);
const ownerSide=()=>practice?0:session?.side||0;
const court=makeCourt({$,ownerSide,getPaused:()=>pausedReason});
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3600);}
function error(id,e){$(id).textContent=e.message||String(e);}
function hideResult(){$('resultModal').hidden=true;}
function team(id){return league.teams.find(t=>t.id===id);}
function saveSession(){try{localStorage.setItem(storeKey,JSON.stringify(session));}catch(e){toast('Keep this tab open. This browser cannot remember your saved duel.');}}
function forget(){try{localStorage.removeItem(storeKey);}catch(e){}session=null;$('savedSession').hidden=true;}
const rosterArt=makeAthleteRenderer({onLoad:drawRosterPortraits});
function portrait(side,i,id){const player=FEATURED.find(p=>p.id===id);return `<canvas width="128" height="128" class="portrait sprite-portrait" data-athlete="${esc(player.name)}" data-side="${side}" aria-hidden="true"></canvas>`;}
function drawRosterPortraits(){premium?.paint();if($('roomLobby').hidden)return;
 for(const canvas of $('roster')?.querySelectorAll?.('canvas[data-athlete]')||[]){
  const name=canvas.dataset.athlete,p={name,id:0,team:Number(canvas.dataset.side),x:0,y:0,vx:0,vy:0,jump:0,hold:0};
  const ctx=canvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,128,128);ctx.save();ctx.translate(64,122);ctx.scale(1.05,1.05);rosterArt.draw(ctx,p,{ps:[p],phase:'playing',ball:{owner:-1}},1000,{facingX:1,forcePose:{name:'idle',frame:0}});ctx.restore();
 }
}

const options=league.teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');
for(const id of ['teamInput','practiceHome','practiceAway'])$(id).innerHTML=options;
$('teamInput').value=$('practiceHome').value='team-3';$('practiceAway').value='team-1';
try{const stored=JSON.parse(localStorage.getItem(storeKey));if(stored?.token&&stored?.code){session=stored;$('savedSession').hidden=false;}}catch(e){}
$('modeInput').onchange=()=>$('weekField').hidden=$('modeInput').value!=='week';
let today=new Date(),sun=new Date(today);sun.setDate(today.getDate()+(7-today.getDay())%7);$('weekInput').value=sun.toISOString().slice(0,10);
$('loginForm').onsubmit=e=>{e.preventDefault();enterCourt(false);};
$('findRivalBtn').onclick=()=>enterCourt(true);
if(hasInvite){$('entryTitle').textContent='Your rival is waiting.';$('entryNote').textContent='Pick a different fantasy team and join the exact match from this invitation. Neutral stats. No numbers to enter.';$('createBtn').textContent='JOIN INVITED MATCH ↗';$('findRivalBtn').hidden=true;$('advancedMode').hidden=true;$('fireOptions').hidden=true;if(session?.code!==invited)$('savedSession').hidden=true;$('createBtn').disabled=true;api(`/api/rooms/${invited}/preview`).then(info=>{if(!info.canJoin){$('entryNote').textContent='This match already has two owners or has closed. Resume your saved duel, or open the home page to create a new match.';return;}$('entryNote').textContent='Challenge '+info.teamName+'. Pick your team, join, and ready up.';$('modeInput').value=info.mode;for(const option of $('teamInput').options)option.disabled=option.value===info.teamId;if($('teamInput').value===info.teamId)$('teamInput').value=league.teams.find(t=>t.id!==info.teamId).id;$('createBtn').disabled=false;}).catch(e=>error('loginError',e));}
$('copyInvite').onclick=async()=>{const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('duel',session.code);try{await navigator.clipboard.writeText(url.href);toast('Match link copied. Send it to your rival.');}catch{window.prompt('Copy and send this match link:',url.href);}};
async function api(path,body,auth=false){const headers={'Content-Type':'application/json'};if(auth&&session)headers.Authorization='Bearer '+session.token;const response=await fetch(path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.error||'Room request failed.');return data;}
async function enterCourt(quick=false){$('loginError').textContent='';$('createBtn').disabled=$('findRivalBtn').disabled=true;
 try{if(session&&(!hasInvite||session.code!==invited)){try{await api(`/api/rooms/${session.code}/leave`,{},true);}catch{}forget();}
 const path=hasInvite?`/api/rooms/${invited}/join`:quick?'/api/play':'/api/rooms';const result=await api(path,{teamId:$('teamInput').value,mode:$('modeInput').value,weekEnding:$('weekInput').value,leaders:chosenLeaders(),leadersConfirmed:$('leadersConfirm').checked});session={token:result.token,code:result.room.code,side:result.side};saveSession();selected=team($('teamInput').value).players.slice(0,2).map(p=>p.id);statDraft={};room=result.room;ready=false;enterRoom();connect();}catch(e){error('loginError',e);}finally{$('createBtn').disabled=$('findRivalBtn').disabled=false;}}
function enterRoom(){$('livePanel').close?.();$('entry').hidden=true;$('roomLobby').hidden=false;$('savedSession').hidden=true;renderRoom();}
function send(m){if(ws?.readyState===WebSocket.OPEN&&ws.bufferedAmount<100000)ws.send(JSON.stringify(m));}
function connect(){clearTimeout(retryTimer);manualLeave=false;const current=ws;if(current){current.onclose=null;current.close();}const url=new URL(`/api/rooms/${session.code}/socket`,location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';ws=new WebSocket(url,['fd-v1','fd-session.'+session.token]);$('roomConnection').textContent='CONNECTING';lastMessageAt=performance.now();
 ws.onopen=()=>{lastMessageAt=performance.now();send({type:'active',active:!document.hidden&&!localExit});};
 ws.onmessage=e=>{lastMessageAt=performance.now();let m;try{m=JSON.parse(e.data);}catch(e){return;}
  if(m.type==='welcome'){session.side=m.side;room=m.room;saveSession();renderRoom();if(m.state){snapshot=m.state;pausedReason=m.pausedReason||'';showGame();}send({type:'active',active:!document.hidden&&!localExit});}
  if(m.type==='room'){room=m.room;renderRoom();}
  if(m.type==='start'){room=m.room;snapshot=m.state;practice=null;pausedReason='';showGame();}
  if(m.type==='state'){snapshot=m.state;lastSnapshotAt=performance.now();pausedReason=localExit?'Decide whether to keep playing.':m.pausedReason||'';if(snapshot.phase==='ended')displayResult(snapshot);}
  if(m.type==='pause'){pausedReason=localExit?'Decide whether to keep playing.':m.reason||'';if(pausedReason)resetInputs();}
  if(m.type==='ack')events=events.filter(x=>x.seq>m.seq);
  if(m.type==='pong'){latency=Math.round(performance.now()-m.at);}
  if(m.type==='error'){error('roomError',m.message);toast(m.message);}
 };
 ws.onclose=e=>{resetInputs();$('roomConnection').textContent='OFFLINE';pausedReason=e.reason==='Resumed in another tab'?'This owner resumed in another tab.':'Connection lost. Reconnecting…';if(!manualLeave&&e.reason!=='Resumed in another tab')retryTimer=setTimeout(async()=>{try{await api(`/api/rooms/${session.code}`,undefined,true);connect();}catch(err){error('roomError',err);pausedReason=err.message;}},1800);};
 ws.onerror=()=>{$('roomConnection').textContent='CONNECTION ERROR';};
}
function renderRoom(){if(!room||!session)return;const me=room.owners[session.side];if(!me)return;ready=me.ready;if(ready&&me.selected.length)selected=[...me.selected];for(const id of ['eligibleConfirm','finalScore','finalConfirm'])$(id).disabled=ready;
 $('roomConnection').textContent=ws?.readyState===WebSocket.OPEN?'CONNECTED':'CONNECTING';$('roomTitle').textContent=room.owners[1]?'Your live matchup':'Send your match link';$('roomMode').textContent=room.mode==='test'?'GAMEPLAY TEST · NEUTRAL WEEKLY ABILITIES':'FINAL-WEEK DUEL · '+room.weekEnding;
 $('owners').innerHTML=room.owners.map((o,s)=>`<div class="owner-tile ${s?'orange':''}"><small>${sideLabel(s)} ${s===session.side?'· YOU':''}</small><strong>${o?esc(o.name):'Waiting for your rival'}</strong><small>${o?esc(team(o.teamId).name):'Open the invitation link to join this court'}</small><br><b>${o?(o.ready?'READY':o.online?'ONLINE · SELECTING':'OFFLINE'):'ONE PLACE OPEN'}</b>${o?.team?`<p class="note" style="margin:9px 0 0">${o.team.players.filter(p=>p.selected).map(p=>esc(p.name)).join(' + ')}${room.mode==='week'?`<br>${o.team.score} FP`:''}</p>`:''}</div>`).join('');
 $('inviteLink').value=location.origin+'/?duel='+room.code;$('invitePanel').hidden=!!room.owners[1];$('eligibilityLabel').hidden=room.mode==='test';
 $('roomFire').textContent=(room.leadersSource==='demo'?'DEMO FIRE STARS · ':'WEEKLY FIRE STARS · ')+Object.entries(room.leaders||{}).filter(([,id])=>id).map(([role,id])=>ROLE_LABELS[role]+': '+(FEATURED.find(p=>p.id===id)?.name||'')).join(' · ');
 $('roomNotice').textContent=room.mode==='test'?'NEUTRAL ARCADE · No weekly stats needed. Two players are preselected; change them if you like, then press Ready. Injury eligibility is not checked in this test mode.':'Enter final weekly totals for your two selected players and your final team score. Each owner confirms their figures; both start from 0–0.';
 $('weekEntries').hidden=room.mode!=='week';$('readyBtn').hidden=ready;$('unreadyBtn').hidden=!ready;$('readyState').textContent=ready?'Your lineup is locked. Waiting for both owners to be online and ready.':'';renderRoster();renderStatEntries();
}
function renderRoster(){if(!room)return;const me=room.owners[session.side],source=team(me.teamId);$('selectionCount').textContent=selected.length+' / 2';$('roster').innerHTML=source.players.map((p,i)=>`<button type="button" class="player-card ${selected.includes(p.id)?'chosen':''}" data-player="${p.id}" aria-pressed="${selected.includes(p.id)}" ${ready?'disabled':''}><span class="badge">${selected.includes(p.id)?'✓':'+'}</span>${portrait(session.side,i,p.id)}<strong>${esc(p.name)}</strong><small>${esc(p.heightDisplay)} · ${p.heightCm.toFixed(2)} cm<br>${p.weightLb} lb · ${p.weightKg.toFixed(1)} kg<br>${room.mode==='test'?'Neutral arcade abilities':'Eligibility to confirm'}${Object.values(room.leaders||{}).includes(p.id)?'<br><b class="flame-text">STARTS ON FIRE</b>':''}</small></button>`).join('');drawRosterPortraits();}
$('roster').onclick=e=>{const b=e.target.closest('[data-player]');if(!b||ready)return;cacheStats();const id=b.dataset.player;if(selected.includes(id))selected=selected.filter(x=>x!==id);else if(selected.length<2)selected.push(id);else return toast('Deselect one player first. Your lineup has two places.');$('eligibleConfirm').checked=false;renderRoster();renderStatEntries();};
const statLabels=[['gp','Games played'],['pts','Points'],['reb','Rebounds'],['ast','Assists'],['three','Threes made'],['stl','Steals'],['blk','Blocks']];
function cacheStats(){for(const p of selected){const row={};for(const [key] of statLabels){const el=$(`stat-${p}-${key}`);if(el)row[key]=el.value;}if(Object.keys(row).length)statDraft[p]=row;}}
function renderStatEntries(){if(!room||room.mode!=='week')return;cacheStats();$('playerStats').innerHTML=selected.map(id=>{const p=team(room.owners[session.side].teamId).players.find(x=>x.id===id);return `<div class="stat-entry"><h3>${esc(p.name)}</h3><div class="fields">${statLabels.map(([key,label])=>`<label>${label}<input id="stat-${p.id}-${key}" type="number" min="0" max="${key==='gp'?7:500}" step="1" required placeholder="Weekly total" value="${esc(statDraft[id]?.[key]??'')}" ${ready?'disabled':''}></label>`).join('')}</div></div>`;}).join('');}
$('readyBtn').onclick=()=>{try{if(ws?.readyState!==WebSocket.OPEN)throw Error('Wait for your room connection.');if(selected.length!==2)throw Error('Select two players from your roster.');if(room.mode==='week'&&!$('eligibleConfirm').checked)throw Error('Confirm both selected players are eligible.');cacheStats();const submission={selected:[...selected],eligible:true,score:0,final:false,stats:{}};if(room.mode==='week'){if(!$('finalScore').value.trim()||!$('finalScore').checkValidity())throw Error('Enter a valid final team fantasy score.');if(!$('finalConfirm').checked)throw Error('Confirm these are the final weekly figures.');submission.score=Number($('finalScore').value);submission.final=true;for(const id of selected){const r={};for(const [key] of statLabels){const el=$(`stat-${id}-${key}`);if(!el?.value.trim()||!el.checkValidity())throw Error('Complete valid weekly totals for both selected players.');r[key]=Number(el.value);}submission.stats[id]=r;}}$('roomError').textContent='';send({type:'ready',submission});}catch(e){error('roomError',e);}};
$('unreadyBtn').onclick=()=>send({type:'unready'});
async function leaveRoom(){if(session){try{await api(`/api/rooms/${session.code}/leave`,{},true);}catch(e){}}manualLeave=true;clearTimeout(retryTimer);ws?.close();ws=null;forget();room=null;snapshot=null;goLobby();$('entry').hidden=false;$('roomLobby').hidden=true;}
$('leaveRoom').onclick=leaveRoom;
$('resumeSession').onclick=async()=>{try{const x=await api(`/api/rooms/${session.code}`,undefined,true);room=x.room;session.side=x.side;enterRoom();connect();}catch(e){error('loginError',e);toast(e.message);}};
$('forgetSession').onclick=()=>{forget();toast('Saved duel forgotten. The old room is unchanged.');};
function neutralTeam(t,ids){return {name:t.name,score:0,confirmed:true,players:t.players.map(p=>({name:p.name,h:p.heightCm,w:p.weightKg,gp:0,pts:0,reb:0,ast:0,three:0,stl:0,blk:0,injured:false,startOnFire:Object.values(chosenLeaders()).includes(p.id),selected:ids.includes(p.id)}))};}
function practicePlayers(){const t=team($('practiceHome').value),opts=t.players.map(p=>`<option value="${p.id}">${esc(p.name)} · ${esc(p.heightDisplay)} · ${p.weightLb} lb</option>`).join('');$('practicePlayer1').innerHTML=$('practicePlayer2').innerHTML=opts;$('practicePlayer2').selectedIndex=1;}
$('practiceHome').onchange=practicePlayers;practicePlayers();
$('practiceBtn').onclick=()=>{if($('practiceHome').value===$('practiceAway').value)return toast('Choose two different fantasy teams.');const picks=[$('practicePlayer1').value,$('practicePlayer2').value];if(picks[0]===picks[1])return toast('Select two different players.');const h=team($('practiceHome').value),a=team($('practiceAway').value);practiceTeams=[neutralTeam(h,picks),neutralTeam(a,premium?.away||a.players.slice(0,2).map(p=>p.id))];practice=createGame(practiceTeams,{practice:true});snapshot=practice.state;pausedReason='';showGame();};
function showGame(){
 film=[];best=[];replayAt=null;seenEvent=priority=tail=0;lastSample=-100;reviewCourt=null;$('endReplay').hidden=true;$('watch').hidden=true;lastScores='0,0';
 if(practice&&premium?.race){snapshot.time=3600;snapshot.target=11}
 document.activeElement?.blur?.();
gameVisible=true;acc=0;localExit=false;lastDraw=null;lastSnapshotAt=performance.now();hideResult();$('lobby').hidden=true;$('game').hidden=false;$('homeName').textContent=practice?practiceTeams[0].name:team(room.owners[0].teamId).name;$('awayName').textContent=practice?practiceTeams[1].name:team(room.owners[1].teamId).name;$('gameTip').textContent=practice?'Arrows / WASD: move · Space: shoot / tap near rim to dunk · E: pass · Shift: boost':'Both owners must keep the browser visible. Your side: '+(sideLabel(session.side))+'.';resetInputs();court.resize();}
function goLobby(){gameVisible=false;practice=null;snapshot=null;localExit=false;pausedReason='';resetInputs();hideResult();$('exitModal').hidden=true;$('game').hidden=true;$('lobby').hidden=false;if(room)renderRoom();else premium?.paint();}
function displayResult(m){if(replayAt!==null||!$('resultModal').hidden)return;const s=ownerSide(),winner=m.scores[0]>m.scores[1]?0:1,st=m.stats[s],names=practice?practiceTeams.map(t=>t.name):room.owners.map(o=>team(o.teamId).name);$('resultMode').textContent=practice?'WARM-UP COMPLETE':room.mode==='week'?'FINAL-WEEK DUEL COMPLETE':'LIVE GAMEPLAY TEST COMPLETE';$('resultTitle').textContent=winner===s?'The week is yours.':'Rival takes the duel.';$('resultScore').textContent=m.scores.join('–');$('resultDetail').textContent=`${names[winner]} wins. Your side: ${st.made}/${st.attempts} shots, ${st.threes} threes, ${st.dunks} dunks, ${st.steals} steals.`;$('resultNote').textContent=practice?'Practice against AI. Neutral weekly abilities.':room.mode==='test'?'Gameplay test only. Neutral weekly abilities. No ESPN result changed.':'Record this result in your league by agreement. No ESPN result changed.';$('rematchBtn').hidden=!practice;$('resultModal').hidden=false;
 $('watch').hidden=best.length===0;
 $('resultTitle').textContent=winner===s?'Victory':'Defeat';
 $('resultMode').textContent=practice?(m.target?'FIRST TO 11':'TWO MINUTES'):'LIVE DUEL';
 $('resultDetail').textContent=names[winner]+' wins';
 $('boxStats').innerHTML=[['Field goals',x=>x.made+'/'+x.attempts],['Threes',x=>x.threes],['Dunks',x=>x.dunks],['Steals',x=>x.steals]].map(([name,f])=>'<div class="lineStat"><strong>'+f(m.stats[0])+'</strong>'+name+'<strong>'+f(m.stats[1])+'</strong></div>').join('');
 record({w:winner===s,opponent:names[1-s],score:m.scores[s]+' – '+m.scores[1-s],mode:practice?(m.target?'11':'CPU'):'Live'});}
$('rematchBtn').onclick=()=>{practice=createGame(practiceTeams,{practice:true});snapshot=practice.state;pausedReason='';showGame();};$('backBtn').onclick=()=>{if(practice)goLobby();else leaveRoom();};
function action(type){if(!gameVisible||pausedReason||snapshot?.phase!=='playing')return;events.push({type,seq:++eventSeq});if(practice){practice.setInput(0,control,[type]);events=[];}else sendInput();}
function sendInput(){if(!gameVisible||practice)return;send({type:'input',control,events:events.slice(0,8)});}
function resetInputs(){control=emptyInput();events=[];keys.clear();joyPointer=shotPointer=boostPointer=null;$('knob').style.transform='translate(0,0)';if(practice){practice.clear(0);if(practice.state.ps)practice.state.ps.forEach(p=>p.hold=0);}else if(ws?.readyState===WebSocket.OPEN)send({type:'input',control,events:[{type:'cancel',seq:++eventSeq}]});}
const keys=new Set();
function keyMove(){let x=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),y=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0),v=court.orientInput(x,y);control.x=v.x;control.y=v.y;control.boost=keys.has('shift');}
document.addEventListener('keydown',e=>{if(!gameVisible||!$('resultModal').hidden||!$('exitModal').hidden)return;const k=e.key.toLowerCase();if(replayAt!==null){if(k==='escape')closeReview();return}if(k==='escape'){ $('exitBtn').onclick();return }if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','shift','e'].includes(k)){e.preventDefault();if(!e.repeat){if(k===' ')action('down');if(k==='e')action('pass');}keys.add(k);keyMove();}});
document.addEventListener('keyup',e=>{const k=e.key.toLowerCase();if(keys.has(k)){keys.delete(k);if(k===' ')action('up');keyMove();}});
function setJoy(e){const r=$('stick').getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.32,d=Math.hypot(dx,dy),scale=d>max?max/d:1,v=court.orientInput(clamp(dx/max,-1,1),clamp(dy/max,-1,1));control.x=v.x;control.y=v.y;$('knob').style.transform=`translate(${dx*scale}px,${dy*scale}px)`;}
$('stick').onpointerdown=e=>{e.preventDefault();if(joyPointer!==null)return;joyPointer=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);setJoy(e);};$('stick').onpointermove=e=>{if(e.pointerId===joyPointer)setJoy(e);};function endJoy(e){if(e.pointerId!==joyPointer)return;joyPointer=null;control.x=control.y=0;$('knob').style.transform='translate(0,0)';}$('stick').onpointerup=endJoy;$('stick').onpointercancel=endJoy;
$('shootBtn').onpointerdown=e=>{e.preventDefault();if(shotPointer!==null)return;shotPointer=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);action('down');};$('shootBtn').onpointerup=e=>{if(e.pointerId===shotPointer){shotPointer=null;action('up');}};$('shootBtn').onpointercancel=e=>{if(e.pointerId===shotPointer){shotPointer=null;action('cancel');}};
$('boostBtn').onpointerdown=e=>{e.preventDefault();boostPointer=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);control.boost=true;};function endBoost(e){if(e.pointerId===boostPointer){boostPointer=null;control.boost=false;}}$('boostBtn').onpointerup=endBoost;$('boostBtn').onpointercancel=endBoost;$('passBtn').onclick=()=>action('pass');
$('exitBtn').onclick=()=>{localExit=true;resetInputs();pausedReason='Decide whether to keep playing.';if(!practice)send({type:'active',active:false});$('exitModal').hidden=false;};$('resumeBtn').onclick=()=>{localExit=false;$('exitModal').hidden=true;pausedReason='';if(!practice)send({type:'active',active:true});};$('leaveBtn').onclick=()=>{if(practice)goLobby();else leaveRoom();};
window.addEventListener('blur',()=>{resetInputs();});document.addEventListener('visibilitychange',()=>{resetInputs();away=document.hidden;if(gameVisible){if(practice)pausedReason=away?'Return to the court to resume.':localExit?'Decide whether to keep playing.':'';else{if(away)pausedReason='Both owners must return to the court.';send({type:'active',active:!away&&!localExit});}}});
$('muteBtn').onclick=()=>{soundOn=!soundOn;$('muteBtn').textContent=soundOn?'Sound on':'Sound off';beep(520);};
function beep(f=650){if(!soundOn)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=f;o.type='triangle';g.gain.setValueAtTime(.055,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.12);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.13);}catch(e){}}
let previous=performance.now(),acc=0,lastScores='0,0';function frame(now){requestAnimationFrame(frame);const delta=Math.min(.1,(now-previous)/1000);previous=now;if(gameVisible&&snapshot){if(replayAt!==null){
 const elapsed=(now-replayAt)*.76,frame=best.find(f=>f.at>=best[0].at+elapsed)||best.at(-1);reviewClock=elapsed;reviewCourt.draw(frame.m);
 if(elapsed>best.at(-1).at-best[0].at+750)closeReview();return;
 }if(practice){if(snapshot.target)snapshot.time=3600;practice.pause(pausedReason);practice.setInput(0,control);acc+=delta;while(acc>=1/60){practice.step(1/60);acc-=1/60;}snapshot=practice.state;if(snapshot.target&&Math.max(...snapshot.scores)>=11&&snapshot.phase==='playing')snapshot.phase='ended';if(snapshot.phase==='ended')displayResult(snapshot);}else{
 if(now-lastSent>=33){lastSent=now;sendInput();}
 if(now-lastMessageAt>4500)pausedReason='Waiting for the room connection…';
 }
 const label=practice?(snapshot.target?'FIRST TO 11 · CPU':'2 MIN · CPU'):`${sideLabel(session.side)} · ${latency}ms`;$('connection').textContent=label;
 // Ease player positions between authoritative snapshots; never infer scores.
 let render=snapshot;if(!practice){render=JSON.parse(JSON.stringify(snapshot));if(lastDraw){const alpha=1-Math.exp(-delta*25);for(let i=0;i<4;i++){render.ps[i].x=lastDraw.ps[i].x+(snapshot.ps[i].x-lastDraw.ps[i].x)*alpha;render.ps[i].y=lastDraw.ps[i].y+(snapshot.ps[i].y-lastDraw.ps[i].y)*alpha;}}lastDraw=render;}
 if(!pausedReason&&render.phase!=='ended'&&now-lastSample>=30){
 lastSample=now;const shot={at:now,m:JSON.parse(JSON.stringify(render))};film.push(shot);if(film.length>95)film.shift();
 if(priority<=1&&render.scores.join(',')!==lastScores){priority=1;best=film.slice();tail=now+1250}
 const ev=render.playEvent;
 if(ev&&ev.id>seenEvent){seenEvent=ev.id;const rank=ev.kind==='dunk'?4:ev.kind==='block'?3:ev.kind==='steal'?2:0;
 if(rank&&rank>=priority){priority=rank;best=film.slice();tail=now+1250}}
 if(now<tail&&best.at(-1)!==shot)best.push(shot);
 }
 court.draw(render);const scoreKey=snapshot.scores.join(',');if(scoreKey!==lastScores){lastScores=scoreKey;beep();}
 }if(session&&ws?.readyState===WebSocket.OPEN&&now-lastPing>1800){lastPing=now;send({type:'ping',at:now});}}requestAnimationFrame(frame);
// Report real connection failures in the page, including static-only hosting.
window.addEventListener('unhandledrejection',e=>{toast(e.reason?.message||'The game could not finish loading. Reload the page.');});

window.addEventListener('error',e=>{if(gameVisible){pausedReason='A game error occurred. Exit and retry, then tell us what happened.';toast(e.message||'Game error. Exit and retry.');}});

function closeReview(){replayAt=null;$('endReplay').hidden=true;$('resultModal').hidden=false;court.resize()}
$('watch').onclick=()=>{if(!best.length)return;reviewClock=0;reviewCourt=makeCourt({$,ownerSide,getPaused:()=>'',clock:()=>reviewClock,observe:false});reviewCourt.resize();replayAt=performance.now();$('resultModal').hidden=true;$('endReplay').hidden=false};
$('endReplay').onclick=closeReview;
if(document.querySelectorAll)premium=mount({$,league,team,FEATURED,rosterArt,hasInvite,practicePlayers,toast});
