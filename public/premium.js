export function mount({$,league,team,FEATURED,rosterArt,hasInvite,practicePlayers,toast}){
 let side=0,picks=[],away=team('team-1').players.slice(0,2).map(p=>p.id),race=false;
 const home=()=>[$('practicePlayer1').value,$('practicePlayer2').value];
 const field=s=>$(s?'practiceAway':'practiceHome');
 function paint(){
  for(const el of document.querySelectorAll('canvas[data-star]')){
   if(!el.getClientRects().length)continue;
   const f=FEATURED.find(x=>x.id===el.dataset.star),ctx=el.getContext('2d');
   if(!f)continue;
   const p={id:f.id,name:f.name,team:+el.dataset.kit,x:0,y:0,vx:0,vy:0};
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,el.width,el.height);
   ctx.translate(el.width/2,el.height-5);ctx.scale(2.35,2.35);
   rosterArt.draw(ctx,p,{phase:'countdown',ball:{owner:-1}},500,{forcePose:{name:'idle',frame:0}});
  }
 }
 function portrait(id,s){return '<canvas aria-hidden="true" width="170" height="270" data-kit="'+s+'" data-star="'+id+'"></canvas>'}
 function refresh(){
  for(let s=0;s<2;s++){
   const t=team(field(s).value),pair=s?away:home();
   $('team'+s).textContent=t.name;
   $('names'+s).textContent=pair.map(id=>FEATURED.find(f=>f.id===id).name.split(' ').slice(1).join(' ')).join('  /  ');
   $('duo'+s).innerHTML=pair.map(id=>portrait(id,s)).join('');
  }paint();
 }
 function choices(){
  const t=team(field(side).value);
  $('choices').innerHTML=t.players.map(p=>'<button class="pickCard" data-pick="'+p.id+'" aria-pressed="'+picks.includes(p.id)+'">'+portrait(p.id,side)+'<b></b><small></small></button>').join('');
  $('choices').querySelectorAll('button').forEach((b,i)=>{let p=t.players[i];b.querySelector('b').textContent=p.name;b.querySelector('small').textContent=p.heightDisplay+'  /  '+p.weightLb+' lb';});
  $('lockPair').disabled=picks.length!==2;
  $('pickNote').textContent=picks.length===2?'Two selected. Tap a player to swap them out.':'Select '+(2-picks.length)+' more.';
  paint();
 }
 let original;
 function edit(s){side=s;original=field(s).value;picks=s?[...away]:home();$('homeField').hidden=!!s;$('awayField').hidden=!s;
  $('pickTitle').textContent=s?'CPU lineup':'Your lineup';
  for(const o of field(s).options)o.disabled=o.value===field(1-s).value;
  choices();$('picker').showModal()}
 $('pickHome').onclick=()=>edit(0);$('pickAway').onclick=()=>edit(1);
 for(const s of [0,1])field(s).onchange=()=>{picks=team(field(s).value).players.slice(0,2).map(p=>p.id);choices()};
 $('choices').onclick=e=>{const id=e.target.closest('[data-pick]')?.dataset.pick;if(!id)return;if(picks.includes(id))picks=picks.filter(x=>x!==id);else if(picks.length<2)picks.push(id);else{$('pickNote').textContent='Deselect a player first.';return}choices()};
 $('picker').onclose=()=>{field(side).value=original};
 $('lockPair').onclick=()=>{if(picks.length!==2)return;original=field(side).value;if(side)away=[...picks];else{practicePlayers();$('practicePlayer1').value=picks[0];$('practicePlayer2').value=picks[1];$('teamInput').value=original}refresh();$('picker').close()};
 for(const el of document.querySelectorAll('dialog .close'))el.onclick=()=>el.closest('dialog').close();
 $('guideBtn').onclick=()=>$('guidePanel').showModal();
 $('duelBtn').onclick=()=>$('livePanel').showModal();
 $('openFire').onclick=()=>{$('livePanel').showModal();$('fireOptions').open=true};
 $('recordBtn').onclick=()=>{const list=historyData();$('historyList').replaceChildren();const w=list.filter(x=>x.w).length;
  const title=document.createElement('h3');title.textContent=list.length?w+' wins  /  '+(list.length-w)+' losses':'No games yet';$('historyList').append(title);
  for(const m of list){let row=document.createElement('div');row.className='lineStat';row.textContent=(m.w?'W':'L')+'  ·  '+m.mode+'  ·  '+m.opponent;let b=document.createElement('strong');b.textContent=m.score;row.append(b);$('historyList').append(row)}$('history').showModal()};
 function format(v){race=v;$('race').setAttribute('aria-pressed',v);$('timed').setAttribute('aria-pressed',!v);$('rulesLabel').textContent='Solo · '+(v?'First to 11':'2 minutes')+' · Neutral stats'}
 $('race').onclick=()=>format(true);$('timed').onclick=()=>format(false);
 if(hasInvite){$('duelBtn').textContent='Join duel';$('livePanel').showModal()}
 $('practiceBtn').disabled=false;refresh();
 return {paint,get away(){return away},get race(){return race}};
}
function historyData(){try{let v=JSON.parse(localStorage.getItem('fd.history.1'));return Array.isArray(v)?v.slice(0,20):[]}catch{return []}}
export function record(item){try{localStorage.setItem('fd.history.1',JSON.stringify([item,...historyData()].slice(0,20)))}catch{}}
