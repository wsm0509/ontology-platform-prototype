'use strict';
const platformAccessKey='ontology-platform-access-v2';
const accessPersonIdsValid=ids=>Array.isArray(ids)&&ids.every(id=>permissionActors.some(a=>a.id===id));
const platformAccess=readPolicy(platformAccessKey,{admins:['HZ001'],editors:[],domains:{}},v=>
  Array.isArray(v?.admins)&&v.admins.length>0&&v.admins.every(id=>permissionActors.some(a=>a.id===id))&&
  v.editors&&typeof v.editors==='object'&&v.domains&&typeof v.domains==='object'&&
  (Array.isArray(v.editors)?accessPersonIdsValid(v.editors):Object.values(v.editors).every(accessPersonIdsValid)));
// 兼容原先按连接器保存的名单，合并去重后统一用于所有系统连接器。
if(platformAccess.saved)platformAccess.saved.editors=[...new Set(Array.isArray(platformAccess.saved.editors)?platformAccess.saved.editors:Object.values(platformAccess.saved.editors).flat())];
Object.assign(permissionDomainNames,platformAccess.saved?.domains);
// 域授权先初始化，恢复动态业务域后再校验可能包含这些域的跨域引用。
if(domainPolicy.error&&Object.keys(platformAccess.saved?.domains||{}).length){
  Object.assign(domainPolicy,readPolicy(domainStoreKey,defaultDomainGrants(),domainDataValid));
  domainPolicy.draft=structuredClone(domainPolicy.saved);
}
function platformAdmin(user=permissionState.userId){return !!platformAccess.saved?.admins.includes(user);}
function connectorEditor(user=permissionState.userId){return platformAdmin(user)||!!platformAccess.saved?.editors.includes(user);}
function domainInScope(domain){return state.domain==='ALL'||state.domain===domain;}
function domainAccess(domain,op='VIEW_MODEL',user=permissionState.userId){
  return domainInScope(domain)&&domainAllowed(domain,op,'',user);
}
function authorizedDomains(op='VIEW_MODEL',user=permissionState.userId){
  return Object.keys(permissionDomainNames).filter(id=>domainAccess(id,op,user));
}
function capabilityDomain(c){return c?.domain||(c?.object&&obj(c.object)?.domain)||'COMMON';}
function platformCanView(user=permissionState.userId){
  return platformDomains().some(id=>domainAllowed(id,'VIEW_MODEL','',user))||objects.some(o=>domainAllowed(o.domain,'VIEW_MODEL',o.id,user));
}
function connectorInScope(c){return !!c&&(state.domain==='ALL'||connectionSupports(c,state.domain));}
function resourceAllowed(kind,id,op,user=permissionState.userId){
  if(kind==='capability'){
    const c=ability(id),operation=['view','use','test'].includes(op)?'VIEW_MODEL':'EDIT_MODEL';
    return op==='create'?authorizedDomains(operation,user).length>0:!!c&&domainAccess(capabilityDomain(c),operation,user);
  }
  if(op==='create')return connectorEditor(user);
  const c=systemConnectors.find(item=>item.id===id);
  if(!connectorInScope(c))return false;
  if(op==='view')return connectorEditor(user)||platformCanView(user);
  return connectorEditor(user);
}
function accessCanManage(kind){return ['admin','connector'].includes(kind)&&platformAdmin();}
function writePlatform(change,allowed=platformAdmin()){
  if(!allowed||!platformAccess.saved)return toast('无权修改此项平台权限');
  const next=structuredClone(platformAccess.saved);
  const issue=change(next);if(issue)return toast(issue);
  try{localStorage.setItem(platformAccessKey,JSON.stringify(next));}catch{return toast('保存失败，请检查浏览器存储权限');}
  platformAccess.saved=next;Object.assign(permissionDomainNames,next.domains);
  permissionState.authorizationVersion++;permissionState.result=null;permissionState.answer=null;
  log('平台权限配置',permissionState.userId,'成功','更新人员或业务域');closeOverlay(true);render();toast('配置已保存');
}
function accessPeople(kind,ids){
  const label=kind==='admin'?'本体平台管理员':'系统连接器管理人员',editable=accessCanManage(kind);
  const note=kind==='admin'?'本体平台管理员可管理所有业务域与系统连接，且只有本体平台管理员可新增业务域。':'直接添加人员，即可新增、编辑、验证及删除全部系统连接器。此名单统一生效，由本体平台管理员维护。';
  return `<section class="panel"><div class="panel-head between"><h3>${label}</h3>${editable?btn('添加人员','access-add','sm','plus',`data-kind="${kind}"`):''}</div><div class="table-wrap"><table class="config-table"><thead><tr><th>人员</th><th>部门</th><th>操作</th></tr></thead><tbody>${ids.map(id=>{
    const person=domainDirectory().find(p=>p.kind==='USER'&&p.id===id);
    return person?`<tr><td class="field-name">${esc(person.label)}<small>${esc(id)}</small></td><td>${esc(person.department)}</td><td>${editable?btn('移除','access-remove','sm','',`data-kind="${kind}" data-id="${esc(id)}"`):'只读'}</td></tr>`:'';
  }).join('')||'<tr><td colspan="3" class="empty">尚未添加人员</td></tr>'}</tbody></table></div><p class="grant-hint">${note}</p></section>`;
}
function resourcePlatformView(){
  if(!platformAccess.saved)return inf(esc(platformAccess.error),'amber');
  const active=permissionState.resourceTab||'domain';
  const bar='<div class="permission-secondary-tabs" role="tablist">'+[['domain','业务域与本体对象'],['connector','系统连接器权限'],['admin','本体平台管理员']].map(([id,label])=>
    `<button role="tab" aria-selected="${active===id}" class="tab ${active===id?'active':''}" data-action="resource-tab" data-id="${id}">${label}</button>`).join('')+'</div>';
  if(active==='admin')return bar+accessPeople(active,platformAccess.saved.admins);
  if(active==='domain'){
    const available=authorizedDomains('MANAGE_GRANTS');
    if(!available.includes(domainPolicy.domain)){domainPolicy.domain=available[0]||'';domainPolicy.scope='';}
    return bar+(available.length?permissionPlatformView():inf('当前范围内没有可管理授权的业务域。'));
  }
  return bar+accessPeople('connector',platformAccess.saved.editors);
}
extraDrawers.accessPerson=function(){
  const d=state.drawer,ids=d.kind==='admin'?platformAccess.saved.admins:platformAccess.saved.editors;
  return frame('添加人员',d.kind==='admin'?'授予本体平台全部管理权限。':'所选人员可以管理全部系统连接器。',field('人员','person',d.draft.person,'select',[['','请选择人员'],...permissionActors.filter(a=>!ids.includes(a.id)).map(a=>[a.id,a.name+' · '+a.id])]),btn('确认添加','access-confirm','primary'));
};
extraDrawers.platformDomain=()=>frame('新增业务域','',field('业务域名称','name',state.drawer.draft.name)+field('业务域标识','id',state.drawer.draft.id),btn('保存','platform-domain-save','primary'));
Object.assign(actionsMap,{
  'resource-tab':el=>{permissionState.resourceTab=el.dataset.id;render();},
  'resource-open':el=>{if(!resourceAllowed('connector',el.dataset.id,'view'))return;permissionState.section='platform';permissionState.resourceTab='connector';navigate('permissions');},
  'access-add':el=>{const kind=el.dataset.kind;if(accessCanManage(kind))openDrawer('accessPerson',{person:''},{kind,actor:permissionState.userId});},
  'access-confirm':()=>{const d=state.drawer;if(d?.type!=='accessPerson'||d.actor!==permissionState.userId)return;writePlatform(v=>{
    if(!permissionActors.some(a=>a.id===d.draft.person))return '请选择人员';
    const ids=d.kind==='admin'?v.admins:v.editors;if(!ids.includes(d.draft.person))ids.push(d.draft.person);
  },accessCanManage(d.kind));},
  'access-remove':el=>writePlatform(v=>{
    const ids=el.dataset.kind==='admin'?v.admins:v.editors;
    if(ids===v.admins&&ids.length===1)return '需要保留至少一位本体平台管理员';
    const index=ids.indexOf(el.dataset.id);if(index>=0)ids.splice(index,1);
  },accessCanManage(el.dataset.kind)),
  'platform-domain-add':()=>{if(platformAdmin())openDrawer('platformDomain',{id:'',name:''});},
  'platform-domain-save':()=>{const d=state.drawer;if(d?.type!=='platformDomain')return;writePlatform(v=>{
    const id=d.draft.id.trim(),name=d.draft.name.trim();
    if(!name||!/^[A-Za-z][A-Za-z0-9_]*$/.test(id)||id in permissionDomainNames||id==='ALL'||Object.values(permissionDomainNames).includes(name))return '请填写唯一的名称与英文标识';
    v.domains[id]=name;
  });}
});
const resourceActions={
  'add-connector':['connector','create'],'edit-connector':['connector','edit'],'save-connector':['connector','edit'],
  'delete-connector':['connector','delete'],'connector-test':['connector','test'],'connector-fail':['connector','test'],
  'system-verify-type':['connector','test'],'system-verify-all':['connector','test'],
  'add-capability':['capability','create'],'edit-capability':['capability','edit'],'save-capability':['capability','edit'],
  'delete-capability':['capability','delete'],'test-capability':['capability','test'],'run-capability':['capability','test'],
  'pipeline-preview':['capability','test'],'pipeline-sync-now':['capability','edit'],'pipeline-sync-due':['capability','edit'],
  'cap-add-map':['capability','edit'],'cap-remove-map':['capability','edit']
};
function resourceActionAllowed(action,el){
  const d=state.drawer;
  const spec=action==='confirm-delete-config'&&['connector','capability'].includes(d?.deleteKind)?[d.deleteKind,'delete']:resourceActions[action];
  if(action==='pipeline-open-sync')return resourceAllowed('capability',el.dataset.id,'edit');
  if(!spec)return null;
  const [kind,op]=spec,id=el?.dataset?.id||d?.originalId||d?.capability||d?.target?.id||d?.draft?.id;
  if(d?.isNew&&d.type==='connector'&&['save-connector','system-verify-type','system-verify-all'].includes(action))return resourceAllowed(kind,'','create');
  if(!resourceAllowed(kind,id,op))return false;
  return true;
}
for(const action of Object.keys(resourceActions)){
  if(!actionsMap[action]||permissionIsEditAction(action))continue;
  const before=actionsMap[action];
  actionsMap[action]=el=>requirePolicyAction(action,el)?before(el):undefined;
}

function knowledgeLinkDomains(k){
  return k.domains??[...new Set([
    ...(k.objects||[]).map(id=>id&&obj(id)?.domain),
    ...(k.scenes||[]).map(id=>appScenes[id]&&sceneBusinessDomain(appScenes[id]))
  ].filter(Boolean))];
}
function knowledgeTargetAllowed(isObject,id,operation='VIEW_MODEL'){
  const target=id&&(isObject?obj(id):appScenes[id]);
  return !!target&&domainAllowed(isObject?target.domain:sceneBusinessDomain(target),operation,isObject?id:'');
}
function knowledgeInDomain(k){
  return knowledgeLinkDomains(k).some(id=>domainAccess(id))&&
    (k.scope==='scene'?k.scenes:k.objects)?.some(id=>knowledgeTargetAllowed(k.scope!=='scene',id));
}
function knowledgeCanRemove(k){
  return !!k&&knowledgeInDomain(k)&&knowledgeLinkDomains(k).every(id=>domainAllowed(id,'EDIT_MODEL'))&&
    (k.scope==='scene'?k.scenes:k.objects).every(id=>knowledgeTargetAllowed(k.scope!=='scene',id,'EDIT_MODEL'));
}
function knowledgeTargets(isObject,edit=false){
  return (isObject?objects:Object.values(appScenes)).filter(t=>knowledgeTargetAllowed(isObject,t.id,edit?'EDIT_MODEL':'VIEW_MODEL')&&
    (edit||domainInScope(isObject?t.domain:sceneBusinessDomain(t))||knowledgeLinks.some(k=>knowledgeInDomain(k)&&(isObject?k.objects:k.scenes)?.includes(t.id))));
}
function knowledgeDomainsField(v){
  v.domains??=state.domain==='ALL'?[]:[state.domain];
  return `<fieldset class="wide domain-choices"><legend>知识适用业务域 *</legend><div>${platformDomains().filter(id=>domainAllowed(id,'EDIT_MODEL')).map(id=>`<label><input type="checkbox" data-knowledge-domain="${esc(id)}" ${v.domains.includes(id)?'checked':''}>${esc(domainTitle(id))}</label>`).join('')}</div></fieldset>`;
}
document.addEventListener('change',e=>{
  const id=e.target.dataset.knowledgeDomain,d=state.drawer;
  if(id&&d?.type==='knowledgeLink'&&domainAllowed(id,'EDIT_MODEL')){
    d.draft.domains=(d.draft.domains||[]).filter(key=>key!==id);if(e.target.checked)d.draft.domains.push(id);d.dirty=true;
  }
  if(e.target.dataset.change==='domain'||e.target.dataset.permissionContext==='userId'){
    state.chat=[];knowledgeContext.query='';permissionState.result=null;permissionState.answer=null;permissionState.touchResult=null;
    closeOverlay(true);render();
  }
});
const capabilityDomainEditor=extraDrawers.capability;
extraDrawers.capability=function(){
  const d=state.drawer,c=d.draft;
  const editable=authorizedDomains('EDIT_MODEL'),preferred=capabilityDomain(c);
  c.domain??=d.isNew&&!editable.includes(preferred)?editable[0]:preferred;
  const domains=editable.map(id=>[id,domainTitle(id)]);
  return capabilityDomainEditor().replace('<div class="form-grid">','<div class="form-grid">'+field('所属业务域','domain',c.domain,'select',domains));
};
const platformScenePage=pages.scenes;
pages.scenes=function(){
  const list=listedScenes();
  if(!list.length)return header('应用场景','当前范围内没有可查看的应用场景。',authorizedDomains('EDIT_MODEL').length?btn('新建本体应用场景','create-scene','primary','plus'):'');
  if(!list.includes(scene()))selectScene(list[0].id);
  return platformScenePage();
};
function sceneAllowed(s,operation='VIEW_MODEL'){return !!s&&domainAccess(sceneBusinessDomain(s),operation);}
function releaseChatAllowed(){return sceneAllowed(appScenes.release);}
const platformAskQuestion=askQuestion;
askQuestion=function(text){if(releaseChatAllowed())return platformAskQuestion(text);};
const platformChatPage=pages.chat;
pages.chat=function(){
  const list=Object.values(appScenes).filter(s=>sceneAllowed(s)&&workflowScene(s).type==='qa');
  const catalog=list.length?`<section class="panel section-gap"><div class="panel-head"><h3>当前业务域的问答场景</h3></div><div class="panel-body">${list.map(s=>{
    const published=!!sceneReleaseEnsure(s).published;
    return `<div class="release-line"><div class="fill"><h4>${esc(s.name)}</h4><p>${esc(domainTitle(sceneBusinessDomain(s)))} · ${published?'已发布':'草稿'}</p></div>${btn('调试问答','debug-qa','sm','chat',`data-id="${esc(s.id)}" ${published||sceneAllowed(s,'EDIT_MODEL')?'':'disabled'}`)}</div>`;
  }).join('')}</div></section>`:'';
  return (releaseChatAllowed()?platformChatPage():header('问答调试',list.length?'选择当前业务域的问答场景。':'当前业务域没有可调试的问答场景。'))+catalog;
};
actionsMap['debug-qa']=el=>{
  const s=appScenes[el.dataset.id];
  if(!sceneAllowed(s)||workflowScene(s).type!=='qa')return;
  const draft=!sceneReleaseEnsure(s).published;
  if(!draft||sceneAllowed(s,'EDIT_MODEL'))knowledgeQAOpen(s,{draft});
};
visible=o=>!!o&&domainInScope(o.domain)&&modelAllowed(o.id,'VIEW_MODEL');
pages.domains=()=>header('业务域','管理本体平台业务域。',platformAdmin()?btn('新增业务域','platform-domain-add','primary','plus'):'')+
  `<section class="panel"><table class="config-table"><thead><tr><th>业务域</th><th>标识</th><th>本体对象数</th></tr></thead><tbody>${platformDomains().map(id=>`<tr><td>${esc(domainTitle(id))}</td><td>${esc(id)}</td><td>${objects.filter(o=>o.domain===id).length}</td></tr>`).join('')}</tbody></table></section>`;
function knowledgeSyncAllowed(w){
  const {result,sceneTargets}=w.sync||{};
  if(!result)return false;
  const selected=result.objects.filter(o=>o.include), byId=new Map(selected.map(o=>[o.uid,o]));
  if(!selected.every(o=>o.mode==='new'?domainAccess(o.domain,'CREATE_OBJECT'):modelAllowed(o.target,'EDIT_MODEL')))return false;
  for(const relation of result.relations.filter(r=>r.include)){
    const from=byId.get(relation.from),to=byId.get(relation.to);
    if(!from||!to)return false;
    const source=from.mode==='new'?from.domain:obj(from.target)?.domain,target=to.mode==='new'?to.domain:obj(to.target)?.domain;
    if(!(from.mode==='new'?domainAccess(source,'MANAGE_RELATION'):modelAllowed(from.target,'MANAGE_RELATION')))return false;
    if(source!==target&&!domainPolicy.saved?.inboundReferences[target]?.includes(source))return false;
  }
  return result.rules.filter(r=>r.include).every(r=>!sceneTargets?.[r.type]||sceneAllowed(appScenes[sceneTargets[r.type]],'EDIT_MODEL'));
}
const sceneViewActions=new Set(['open-scene','select-scene','test-scene','run-scene','workflow-test','workflow-run','scene-release-check','scene-release-open','scene-release-history','scene-release-snapshot','knowledge-qa-open-embedded','knowledge-qa-run']);
const sceneEditActions=new Set(['scene-release-edit','scene-release-prepare','scene-release-publish','scene-release-rollback','scene-release-confirm-rollback','knowledge-qa-open-draft','knowledge-qa-save','knowledge-qa-save-reference']);
const permissionPreviewActions={
  'permission-check':()=>modelAllowed(permissionState.preview.object,'VIEW_MODEL'),
  'permission-ask':()=>modelAllowed('ReleaseOrder','VIEW_MODEL')&&knowledgeTargetAllowed(true,'Material'),
  'permission-touch-run':()=>modelAllowed('ReleaseOrder','VIEW_MODEL')&&permissionTouchLayers.every(l=>knowledgeTargetAllowed(true,l.object)),
  'assertion-test':el=>modelAllowed(el?.dataset?.id,'VIEW_MODEL')
};
const previousResourceAction=resourceActionAllowed;
resourceActionAllowed=function(action,el){
  if(Object.hasOwn(permissionPreviewActions,action))return permissionPreviewActions[action](el);
  const d=state.drawer;
  if(action==='add-object')return authorizedDomains('CREATE_OBJECT').length>0;
  if(action==='graph-add-relation')return modelAllowed(state.object,'MANAGE_RELATION');
  if(action==='sync-view-batch')return knowledgeSync.batches.some(b=>b.id===el?.dataset?.id&&b.objects.every(id=>modelAllowed(id,'VIEW_MODEL')));
  if(action==='wizard-save'){
    const w=state.wizard;
    return !!w&&(w.mode==='knowledge'?knowledgeSyncAllowed(w):w.objectAction==='existing'?modelAllowed(w.existingObject,'EDIT_MODEL'):domainAccess(w.domain,'CREATE_OBJECT'));
  }
  if(action==='save-capability'){
    return d?.type==='capability'&&domainAccess(capabilityDomain(d.draft),'EDIT_MODEL')&&(d.isNew||resourceAllowed('capability',d.originalId,'edit'));
  }
  if(['create-scene','add-knowledge-link','knowledge-sync'].includes(action))return authorizedDomains('EDIT_MODEL').length>0;
  if(action==='save-new-scene')return d?.type==='sceneCreate'&&domainAccess(d.draft.domain||(state.domain!=='ALL'?state.domain:sceneBusinessDomain(sceneTemplates[d.draft.template]||scene())),'EDIT_MODEL');
  if(action==='save-knowledge-link')return authorizedDomains('EDIT_MODEL').length>0;
  if(action==='delete-knowledge-link'||action==='confirm-delete-config'&&d?.deleteKind==='knowledgeLink'){
    return knowledgeCanRemove(action==='confirm-delete-config'?d.target:knowledgeLinks[Number(el?.dataset?.index)]);
  }
  if(action==='sync-edit-rule'||action==='sync-save-rule'){
    const draft=action==='sync-save-rule'?d?.draft:null;
    const current=knowledgeSync.rules.find(r=>r.id===(draft?.id||el?.dataset?.id));
    return !!current&&[current,...(draft?[draft]:[])].every(r=>modelAllowed(r.object,'EDIT_MODEL')&&(!r.sceneId||sceneAllowed(appScenes[r.sceneId],'EDIT_MODEL')));
  }
  if(action==='confirm-delete-config'&&d?.deleteKind==='scene')return sceneAllowed(appScenes[d.target.id],'EDIT_MODEL');
  if(action==='confirm-delete-config'&&d?.deleteKind==='binding')return sceneAllowed(appScenes[d.owner.scene],'EDIT_MODEL');
  if(sceneReleaseMutations.has(action)||sceneViewActions.has(action)||sceneEditActions.has(action)){
    const explicitId=(action.startsWith('scene-release-')||['open-scene','select-scene','delete-scene'].includes(action))?el?.dataset?.id:'';
    const id=explicitId||d?.entrySceneId||d?.sceneId||scene()?.id;
    return sceneAllowed(appScenes[id],sceneViewActions.has(action)?'VIEW_MODEL':'EDIT_MODEL');
  }
  return previousResourceAction(action,el);
};
for(const action of new Set([...sceneReleaseMutations,...sceneViewActions,...sceneEditActions,...Object.keys(permissionPreviewActions),'knowledge-sync','sync-edit-rule','sync-save-rule','sync-view-batch','graph-add-relation'])){
  if(!actionsMap[action]||permissionIsEditAction(action))continue;
  const before=actionsMap[action];actionsMap[action]=el=>requirePolicyAction(action,el)?before(el):undefined;
}
const commonPermissionRuleView=permissionRuleView,commonPermissionSourcesView=permissionSourcesView;
permissionRuleView=()=>domainAccess('COMMON')||domainCanManage('COMMON')?commonPermissionRuleView():inf('权限清单断言在公共域配置，请切换至有权限的公共域。');
permissionSourcesView=()=>domainAccess('COMMON')||domainCanManage('COMMON')?commonPermissionSourcesView():inf('权限来源在公共域配置，请切换至有权限的公共域。');
render();
