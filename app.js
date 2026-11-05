import {startFirebase} from './firebase-start.js?v=auth-first-1';
import {firebaseConfig} from './config.js?v=firebase-1';
import {dayKey,selectTasks,taskCounts,inSpace,tasksInSpace,defaultSpace} from './model.js?v=spaces-1';
import {themes,defaultTheme,getTheme,applyTheme} from './themes.js?v=themes-1';
const $=s=>document.querySelector(s),key='task-pocket-local-v1';
let tasks=[],categories=[],spaces=[],space=defaultSpace,spacesReady=false,spacesError='',category='all',filter='open',editing=null,cloud=null,user=null,ready=false,stops=[],generation=0;
const themeCache=globalThis.TaskPocketThemeCache;
let savedTheme=getTheme(themeCache.active()?.theme).id,appearanceLoaded=false,appearanceSaving=false;
const uid=()=>crypto.randomUUID();
const text=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;return e;};
const button=(label,fn,cls)=>{const b=text('button',label,cls);b.type='button';b.onclick=fn;return b;};
function error(e){$('#message').textContent=`操作できませんでした。${e.message||e}`;}
function spaceName(){return space===defaultSpace?'課題':spaces.find(s=>s.id===space)?.name||'スペース';}
function itemName(){return space===defaultSpace?'課題':'項目';}
function currentCategories(){return inSpace(categories,space);}
function scopedData(data,target=space){return target===defaultSpace?data:{...data,spaceId:target};}
function persistLocal(){localStorage.setItem(key,JSON.stringify({tasks,categories,spaces}));}
function localLoad(){
  try{
    const data=JSON.parse(localStorage.getItem(key)||'{"tasks":[],"categories":[],"spaces":[]}');
    if(!Array.isArray(data.tasks)||!Array.isArray(data.categories)||(data.spaces!==undefined&&!Array.isArray(data.spaces)))throw Error('保存データの形式を確認してください。');
    tasks=data.tasks;categories=data.categories;spaces=data.spaces||[];spacesReady=true;
  }catch(e){tasks=[];categories=[];spaces=[];error(e);}
}
function effectiveTasks(){return tasksInSpace(tasks,categories,space);}
async function save(kind,id,data){
  if(!ready)throw Error('読み込みが完了するまでお待ちください。');
  if(cloud){if(!user)throw Error('Googleでログインしてください。');await cloud.setDoc(cloud.doc(cloud.db,'users',user.uid,kind,id),data);}
  else{
    const list=kind==='tasks'?tasks:kind==='spaces'?spaces:categories,i=list.findIndex(x=>x.id===id);
    if(i<0)list.push({id,...data});else list[i]={id,...data};persistLocal();render();
  }
}
async function remove(kind,id){
  if(!ready)throw Error('読み込みが完了するまでお待ちください。');
  if(cloud){if(!user)throw Error('Googleでログインしてください。');await cloud.deleteDoc(cloud.doc(cloud.db,'users',user.uid,kind,id));}
  else{if(kind==='tasks')tasks=tasks.filter(t=>t.id!==id);else categories=categories.filter(c=>c.id!==id);persistLocal();render();}
}
function categoryName(id){return currentCategories().find(c=>c.id===id)?.name||'未分類';}
function dot(color){const e=text('span','','dot');e.style.background=/^#[0-9a-f]{6}$/i.test(color)?color:'#899782';return e;}
function render(){
  const all=effectiveTasks(),scoped=category==='all'?all:all.filter(t=>t.categoryId===category),count=taskCounts(scoped),cats=currentCategories();
  $('#pending').textContent=count.pending;$('#due-today').textContent=count.today;$('#overdue').textContent=count.overdue;
  $('#total').textContent=all.filter(t=>t.status!=='done').length;
  $('#all-label').textContent=space===defaultSpace?'すべての課題':'すべての項目';
  $('#view-title').textContent=category==='all'?(space===defaultSpace?'すべての課題':spaceName()):categoryName(category);
  $('#view-subtitle').textContent=space===defaultSpace?'とあえずできそうなことから処理。':'思いついたことを、ここに残す。';
  $('#space-name').textContent=spaceName();$('#space-context').textContent=`保存先：${spaceName()}`;
  $('#add').textContent=`＋ ${itemName()}を追加`;
  $('#search').placeholder=`${itemName()}を検索…`;$('#search').setAttribute('aria-label',`${itemName()}を検索`);
  $('.stats').hidden=space!==defaultSpace;
  $('#all').classList.toggle('active',category==='all');$('#categories').replaceChildren();
  for(const c of [...cats].sort((a,b)=>a.order-b.order).concat({id:'',name:'未分類',color:'#899782'})){
    const b=button('',()=>{category=c.id;render();},`nav ${category===c.id?'active':''}`);
    b.append(dot(c.color),text('span',c.name,'category-label'),text('span',all.filter(t=>t.categoryId===c.id&&t.status!=='done').length));$('#categories').append(b);
  }
  const list=selectTasks(all,{category,filter,query:$('#search').value,sort:$('#sort').value});$('#tasks').replaceChildren();
  if(!list.length){
    const e=text('div','','empty');
    e.append(text('div','✓','empty-symbol'),text('h3',all.length?`該当する${itemName()}はありません`:`最初の${itemName()}を、ここから。`),text('p',all.length?'カテゴリーや検索条件を変えてみましょう。':`「${itemName()}を追加」から登録できます。カテゴリーはこのスペース専用です。`));$('#tasks').append(e);
  }
  for(const t of list){
    const row=text('article','',`task ${t.status==='done'?'completed':''}`),check=button(t.status==='done'?'✓':'',async()=>{
      try{check.disabled=true;const {id,...data}=tasks.find(x=>x.id===t.id);await save('tasks',id,{...data,status:t.status==='done'?'todo':'done'});}catch(e){error(e);}finally{check.disabled=false;}
    },`check ${t.status==='done'?'completed':''}`);
    check.setAttribute('aria-label',t.status==='done'?'未完了に戻す':'完了にする');
    const body=text('div','','task-body'),meta=text('div','','task-meta'),badge=button('',()=>openTask(t.id,'categoryId'),'badge category-edit');
    badge.setAttribute('aria-label',t.title+'の分類を変更（現在：'+categoryName(t.categoryId)+'）');badge.title='分類を変更';
    badge.append(dot(cats.find(c=>c.id===t.categoryId)?.color),text('span',categoryName(t.categoryId)),text('span','▾'));
    meta.append(badge,text('span',t.due?`${t.due.replaceAll('-','/')} 締切`:'締切なし',t.status!=='done'&&t.due&&t.due<dayKey()?'late':''),text('span',{todo:'未着手',doing:'進行中',done:'完了'}[t.status]));
    body.append(button(t.title,()=>openTask(t.id),'task-title'),meta);if(t.note)body.append(text('p',t.note,'note'));row.append(check,body);$('#tasks').append(row);
  }
  renderCategories();renderSpaces();$('#add').disabled=!ready;$('#manage').disabled=!ready;
}
function switchSpace(id){
  if(id!==defaultSpace&&!spaces.some(s=>s.id===id))return;
  for(const dialog of [$('#task-dialog'),$('#category-dialog')])if(dialog.open)dialog.close();
  space=id;category='all';filter='open';$('#search').value='';$('#sort').value='due';$('#message').textContent='';
  document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='open'));
  if($('#space-dialog').open)$('#space-dialog').close();render();
}
function renderSpaces(){
  const root=$('#space-list');root.replaceChildren();
  const initial=button('課題',()=>switchSpace(defaultSpace),`space-open ${space===defaultSpace?'selected':''}`);
  initial.append(text('small','最初に表示されるスペース'));root.append(initial);
  for(const s of [...spaces].sort((a,b)=>a.createdAt-b.createdAt)){
    const row=text('div','','space-row'),open=button(s.name,()=>switchSpace(s.id),`space-open ${space===s.id?'selected':''}`),rename=button('名前を変更',()=>{
      const name=prompt('スペースの名前',s.name)?.trim();if(!name)return;
      if(name.length>40){error(Error('名前は40文字以内で入力してください。'));return;}
      const {id,...data}=s;save('spaces',id,{...data,name}).catch(error);
    });open.append(text('small','独立した項目・カテゴリー'));rename.disabled=!ready||!spacesReady;row.append(open,rename);root.append(row);
  }
  $('#space-error').textContent=spacesError;
  $('#create-space').disabled=!ready||!spacesReady;
}
function openTask(id=null,focusField='title'){
  if(!ready)return;editing=id;const t=effectiveTasks().find(x=>x.id===id),f=$('#task-form'),cats=currentCategories();f.reset();
  $('#form-title').textContent=`${itemName()}を${t?'編集':'追加'}`;$('#title-label').textContent=space===defaultSpace?'課題名':'タイトル';
  f.elements.categoryId.replaceChildren(new Option('未分類',''),...cats.map(c=>new Option(c.name,c.id)));
  f.elements.title.value=t?.title||'';f.elements.categoryId.value=t?.categoryId||(!t&&category!=='all'?category:'');
  f.elements.due.value=t?.due||'';f.elements.status.value=t?.status||'todo';f.elements.note.value=t?.note||'';
  $('#delete-task').hidden=!t;$('#task-dialog').showModal();f.elements[focusField].focus();
}
$('#task-form').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,b=f.querySelector('[type=submit]');if(!f.elements.title.value.trim())return f.elements.title.focus();
  const target=space,old=tasks.find(t=>t.id===editing),current=generation;
  try{b.disabled=true;await save('tasks',editing||uid(),scopedData({title:f.elements.title.value.trim(),categoryId:f.elements.categoryId.value,due:f.elements.due.value,status:f.elements.status.value,note:f.elements.note.value.trim(),createdAt:old?.createdAt||Date.now()},target));if(current===generation)$('#task-dialog').close();}
  catch(e){error(e);}finally{b.disabled=false;}
};
$('#delete-task').onclick=async()=>{if(confirm(`この${itemName()}を削除しますか？`))try{await remove('tasks',editing);$('#task-dialog').close();}catch(e){error(e);}};
function renderCategories(){
  const root=$('#category-list');root.replaceChildren();const ordered=[...currentCategories()].sort((a,b)=>a.order-b.order);
  for(const [i,c]of ordered.entries()){
    const row=text('div','','category-row'),name=document.createElement('input'),color=document.createElement('input');
    name.type='text';name.value=c.name;name.maxLength=40;name.setAttribute('aria-label','カテゴリー名');color.type='color';color.value=c.color;color.setAttribute('aria-label','色');
    const update=async()=>{if(!name.value.trim())return name.focus();try{const {id,...data}=c;await save('categories',id,{...data,name:name.value.trim(),color:color.value});}catch(e){error(e);}};
    row.append(name,color,button('保存',update),button('↑',async()=>{
      if(!i)return;try{
        const previous=ordered[i-1];
        if(cloud){const batch=cloud.writeBatch(cloud.db);for(const [item,order]of [[c,previous.order],[previous,c.order]]){const {id,...data}=item;batch.set(cloud.doc(cloud.db,'users',user.uid,'categories',id),{...data,order});}await batch.commit();}
        else{[c.order,previous.order]=[previous.order,c.order];persistLocal();render();}
      }catch(e){error(e);}
    }),button('削除',async()=>{if(!confirm(`「${c.name}」を削除しますか？ 登録内容は未分類に残ります。`))return;try{await remove('categories',c.id);if(category===c.id){category='';render();}}catch(e){error(e);}},'danger'));root.append(row);
  }
}
$('#category-form').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),name=f.elements.name.value.trim();if(!name)return;
  try{b.disabled=true;await save('categories',uid(),scopedData({name,color:f.elements.color.value,order:Math.max(0,...currentCategories().map(c=>c.order))+1}));f.reset();}catch(e){error(e);}finally{b.disabled=false;}
};
$('#space-switch').onclick=()=>{$('#space-dialog').showModal();renderSpaces();};
$('#space-form').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,name=f.elements.name.value.trim(),b=$('#create-space');if(!name||!spacesReady)return;
  const id=uid(),current=generation;
  try{b.disabled=true;await save('spaces',id,{name,createdAt:Date.now()});if(current===generation){f.reset();switchSpace(id);}}
  catch(e){$('#space-error').textContent=`作成できませんでした。${e.message||e}`;}
  finally{b.disabled=!ready||!spacesReady;}
};
$('#all').onclick=()=>{category='all';render();};$('#manage').onclick=()=>$('#category-dialog').showModal();$('#add').onclick=()=>openTask();$('#search').oninput=render;$('#sort').onchange=render;
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));render();});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.close).close());
$('#today').textContent=new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(new Date());
$('#export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({tasks,categories,spaces},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`task-pocket-${dayKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.addEventListener('storage',e=>{if(!firebaseConfig&&e.key===key){localLoad();if(space!==defaultSpace&&!spaces.some(s=>s.id===space))space=defaultSpace;render();}});
function subscribeSpaces(current,db,u){
  stops.push(db.onSnapshot(db.collection(db.db,'users',u.uid,'spaces'),snapshot=>{
    if(current!==generation)return;
    spaces=snapshot.docs.map(d=>({...d.data(),id:d.id}));spacesReady=true;spacesError='';
    if(space!==defaultSpace&&!spaces.some(s=>s.id===space))switchSpace(defaultSpace);else render();
  },()=>{
    if(current!==generation)return;
    spacesReady=false;spacesError='スペースを読み込めません。新しいFirestoreルールの公開と接続を確認してください。';renderSpaces();
  }));
}
async function boot(){
  if(!firebaseConfig){
    localLoad();loadLocalAppearance();ready=true;
    $('#auth').textContent='この端末で利用中';
    $('#auth').onclick=()=>alert('端末間の同期にはconfig.jsのFirebase設定が必要です。README.mdをご覧ください。');
    $('#connection').textContent='○ ローカル保存モード · このブラウザーだけに保存されます（端末間の同期なし）';
    render();return;
  }
  render();$('#auth').disabled=true;
  try{
    const {auth,session,loadStore}=await startFirebase(firebaseConfig);
    $('#auth').onclick=async()=>{
      try{
        $('#auth').disabled=true;
        if(user)await auth.signOut(session);
        else await auth.signInWithPopup(session,new auth.GoogleAuthProvider());
      }catch(e){error(e);}
      finally{$('#auth').disabled=false;}
    };
    auth.onAuthStateChanged(session,async u=>{
      const current=++generation;
      stops.forEach(f=>f());stops=[];cloud=null;user=u;ready=false;tasks=[];categories=[];spaces=[];space=defaultSpace;spacesReady=false;spacesError='';category='all';
      for(const dialog of document.querySelectorAll('dialog'))if(dialog.open)dialog.close();
      resetAppearance();
      $('#auth').disabled=false;
      $('#auth').textContent=u?'ログアウト':'Googleでログイン';
      $('#connection').textContent=u?`${u.email} · ログイン済み、課題を読み込み中…`:'Googleでログインすると、スマホとPCで同期できます。';
      render();if(!u)return;
      try{
        const db=await loadStore();
        if(current!==generation)return;
        cloud=db;appearanceStatus();subscribeAppearance(current);subscribeSpaces(current,db,u);
        const loaded=new Set(),failed=new Set();
        for(const kind of ['tasks','categories']){
          stops.push(db.onSnapshot(db.collection(db.db,'users',u.uid,kind),{includeMetadataChanges:true},snapshot=>{
            if(current!==generation)return;
            const data=snapshot.docs.map(d=>({...d.data(),id:d.id}));
            if(kind==='tasks')tasks=data;else categories=data;
            loaded.add(kind);ready=loaded.size===2&&failed.size===0;
            $('#connection').textContent=failed.size?'同期エラー · 設定と接続を確認してください':`${u.email} · ${snapshot.metadata.fromCache?'キャッシュ表示（接続確認中）':snapshot.metadata.hasPendingWrites?'変更を送信中…':'クラウドに接続済み'}`;
            render();
          },e=>{
            if(current!==generation)return;
            failed.add(kind);ready=false;$('#connection').textContent='同期エラー · 設定と接続を確認してください';error(e);render();
          }));
        }
      }catch(e){
        if(current!==generation)return;
        $('#connection').textContent='ログイン済み · 課題の読み込みに失敗しました。再読み込みしてください。';
        error(e);render();
      }
    },e=>{
      $('#auth').disabled=false;$('#auth').textContent='Googleでログイン';
      $('#connection').textContent='ログイン状態を確認できませんでした。再読み込みしてください。';error(e);
    });
  }catch(e){
    $('#connection').textContent='Firebaseに接続できません。設定とネットワークを確認して再読み込みしてください。';
    $('#auth').textContent='接続エラー';error(e);
  }
}
function appearanceStatus(){
  $('#theme-status').textContent=!firebaseConfig?'保存するとこのブラウザーに記憶します。':!user?'未ログインのためプレビューのみです。Googleでログインすると保存できます。':!appearanceLoaded?'アカウントの配色を読み込んでいます。':'保存するとGoogleアカウントに紐づき、他の端末にも反映されます。';
  $('#save-theme').disabled=appearanceSaving||Boolean(firebaseConfig&&(!user||!appearanceLoaded||!cloud));
}
function resetAppearance(){
  if($('#appearance-dialog').open)$('#appearance-dialog').close();
  const cached=user?themeCache.read(user.uid):null;
  savedTheme=getTheme(cached?.theme).id;appearanceLoaded=Boolean(cached);appearanceSaving=false;
  if(cached)cacheAppearance();else themeCache.clearActive();
  applyTheme(savedTheme);$('#theme-error').textContent='';appearanceStatus();
}
function loadLocalAppearance(){
  try{savedTheme=getTheme(themeCache.read('local')?.theme||localStorage.getItem('task-pocket-theme-v1')).id;}catch{savedTheme=defaultTheme;}
  appearanceLoaded=true;applyTheme(savedTheme);appearanceStatus();
}
function cacheAppearance(){const t=getTheme(savedTheme);return themeCache.write(user?.uid||'local',t.id,t.colors);}
function subscribeAppearance(current){
  const ref=cloud.doc(cloud.db,'users',user.uid,'settings','appearance');
  stops.push(cloud.onSnapshot(ref,snapshot=>{
    if(current!==generation)return;
    if(!snapshot.exists()&&snapshot.metadata.fromCache)return;
    savedTheme=getTheme(snapshot.data()?.theme).id;appearanceLoaded=true;cacheAppearance();
    if(!$('#appearance-dialog').open)applyTheme(savedTheme);
    $('#theme-error').textContent='';appearanceStatus();
  },()=>{
    if(current!==generation)return;
    appearanceStatus();
    $('#theme-status').textContent='配色を同期できません。Firestoreルールと接続を確認してください。';
    $('#theme-error').textContent='配色保存用の新しいFirestoreルールが公開されているか確認してください。';
  }));
}
for(const t of themes){
  const label=text('label','','theme-option'),input=document.createElement('input'),sample=text('span','','theme-sample'),copy=text('span','','theme-copy');
  input.type='radio';input.name='theme';input.value=t.id;
  input.onchange=()=>{applyTheme(t.id);$('#theme-error').textContent='';};
  for(const color of [t.colors.bg,t.colors.side,t.colors.accent]){const swatch=text('span','','theme-swatch');swatch.style.background=color;sample.append(swatch);}
  sample.setAttribute('aria-hidden','true');copy.append(text('strong',t.name),text('small',t.description));label.append(input,sample,copy);$('#theme-options').append(label);
}
$('#appearance').onclick=()=>{
  const dialog=$('#appearance-dialog');
  $('#appearance-form').elements.theme.value=savedTheme;$('#theme-error').textContent='';appearanceStatus();dialog.showModal();
};
$('#appearance-dialog').addEventListener('close',()=>applyTheme(savedTheme));
$('#appearance-dialog').addEventListener('cancel',e=>{if(appearanceSaving)e.preventDefault();});
$('#appearance-form').onsubmit=async e=>{
  e.preventDefault();if(appearanceSaving)return;
  const theme=getTheme(e.currentTarget.elements.theme.value).id,current=generation;
  if(firebaseConfig&&(!user||!appearanceLoaded||!cloud))return;
  appearanceSaving=true;appearanceStatus();
  const controls=Array.from(e.currentTarget.querySelectorAll('input,button'));
  controls.forEach(control=>control.disabled=true);
  try{
    if(cloud)await cloud.setDoc(cloud.doc(cloud.db,'users',user.uid,'settings','appearance'),{theme});
    else localStorage.setItem('task-pocket-theme-v1',theme);
    if(current!==generation)return;
    savedTheme=theme;cacheAppearance();applyTheme(theme);$('#appearance-dialog').close();
  }catch{
    if(current!==generation)return;
    $('#theme-error').textContent='保存できませんでした。接続とFirestoreルールを確認して、もう一度お試しください。';
  }finally{
    controls.forEach(control=>control.disabled=false);
    if(current===generation){appearanceSaving=false;appearanceStatus();}
  }
};
applyTheme(savedTheme);
boot();
