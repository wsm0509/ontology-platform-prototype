/* 域授权按主体保存。对象覆盖只替换该主体的默认操作，人员和部门授权合并取并集。 */
'use strict';
const domainOperations = [
  ['VIEW_MODEL','查看对象模型'], ['EDIT_MODEL','编辑对象模型'], ['DELETE_MODEL','删除对象模型'],
  ['MANAGE_RELATION','创建及维护关系'], ['CONFIGURE_ROW_POLICY','配置行权限断言'],
  ['CREATE_OBJECT','创建对象模型'], ['MANAGE_GRANTS','管理本域授权']
];
const domainDepartments = [['D01','工程管理部'],['D02','项目管理部'],['D03','产品管理部'],['D04','质量管理部']];
const permissionDomainNames = {COMMON:'公共域',BASELINE:'项目管理域',engineering:'工程管理域',product:'产品管理域',organization:'组织管理域',supply:'供应链管理域',quality:'质量管理域'};
const domainTitle = id => permissionDomainNames[id] || id;
const platformDomains = () => [...new Set([...objects.map(o=>o.domain).filter(Boolean),...Object.keys(permissionDomainNames)])];
const domainSources = id => [...new Set([...platformDomains(),...Object.keys(permissionDomainNames)])].filter(d=>d!==id);
const domainStoreKey='ontology-workspace-domain-v1';
function defaultDomainGrants(){
  const domainGrants={};
  for(const domain of platformDomains()){
    domainGrants[domain+'|USER|HZ001']=domainOperations.map(([id])=>id);
    for(const id of ['HZ002','HZ003','HZ004'])domainGrants[domain+'|USER|'+id]=['VIEW_MODEL'];
  }
  domainGrants['COMMON|DEPT|D01']=['VIEW_MODEL'];
  return {domainGrants,objectOverrides:{},inboundReferences:{COMMON:['BASELINE','engineering','product'],BASELINE:['COMMON']}};
}
function readPolicy(key,initial,valid){
  try {
    const raw=globalThis.localStorage?.getItem(key);
    if(raw==null)return {saved:initial,error:''};
    const data=JSON.parse(raw);
    if(valid(data))return {saved:data,error:''};
  } catch {}
  return {saved:null,error:'无法读取已保存的配置，请检查浏览器本地存储。'};
}
function policySave(store,key,data,label){
  try {
    globalThis.localStorage.setItem(key,JSON.stringify(data));
  } catch {
    store.error='未能写入浏览器存储，草稿已保留。请检查存储权限后重试。'; render(); return;
  }
  store.saved=structuredClone(data);
  store.error='';
  permissionState.authorizationVersion++;
  permissionState.result=null; permissionState.answer=null;
  log(label,permissionState.userId,'成功','保存到当前浏览器');
  render();toast(label+'已保存');
}
function domainDataValid(g){
  return ['domainGrants','objectOverrides','inboundReferences'].every(k=>g?.[k]&&typeof g[k]==='object'&&!Array.isArray(g[k])&&
    Object.entries(g[k]).every(([key,list])=>Array.isArray(list)&&list.every(id=>k==='inboundReferences'?domainSources(key).includes(id):domainOperations.slice(0,k==='domainGrants'?7:5).some(([v])=>v===id))));
}
const domainPolicy={...readPolicy(domainStoreKey,defaultDomainGrants(),domainDataValid),domain:'COMMON',scope:'',filter:'',query:'',draft:null};
domainPolicy.draft=structuredClone(domainPolicy.saved);
function domainAllowed(domain,operation,objectId='',user=permissionState.userId,data=domainPolicy.saved){
  if(typeof platformAdmin==='function'&&platformAdmin(user)&&data===domainPolicy.saved&&platformDomains().includes(domain)&&(!objectId||obj(objectId)?.domain===domain))return true;
  return domainGranted(domain,operation,objectId,user,data);
}
function domainGranted(domain,operation,objectId,user,data){
  const actor=permissionActors.find(a=>a.id===user);
  if(!actor||!data||!domain||objectId&&obj(objectId)?.domain!==domain)return false;
  const keys=[domain+'|USER|'+user,domain+'|DEPT|'+actor.department];
  return keys.some(key=>{
    const actions=(objectId?data.objectOverrides[key+'|'+objectId]:null)??data.domainGrants[key]??[];
    return actions.includes(operation);
  });
}
function modelAllowed(id,op){const model=id&&obj(id);return !!model&&(typeof domainInScope!=='function'||domainInScope(model.domain))&&domainAllowed(model.domain,op,id);}
function domainCanManage(id){return (typeof domainInScope!=='function'||domainInScope(id))&&domainAllowed(id,'MANAGE_GRANTS');}
function domainCanReference(from,to,data=domainPolicy.saved){
  const source=obj(from),target=obj(to);
  return !!source&&!!target&&modelAllowed(from,'MANAGE_RELATION')&&
    (source.domain===target.domain||!!data?.inboundReferences[target.domain]?.includes(source.domain));
}
function policyFooter(store,kind,dirty,extra=''){
  return `<div class="panel policy-footer"><div role="status" class="${store.error?'danger-text':dirty?'policy-dirty':'muted'}">${esc(store.error||(dirty?'有未保存的修改':'已与当前配置同步'))}</div><div class="row">${extra}${btn('取消修改',kind+'-cancel','','',dirty?'':'disabled')}${btn('保存配置',kind+'-save','primary','check',dirty?'':'disabled')}</div></div>`;
}
function policySelect(label,key,choices,current,disabled=false){
  return `<label class="policy-select"><span>${label}</span><select data-policy="${key}" ${disabled?'disabled':''}>${options(choices,current)}</select></label>`;
}
function policySwitch(label,key,choices,current,disabled=false){
  return `<div class="policy-switch" role="group" aria-label="${label}">${choices.map(([id,name])=>`<button type="button" data-action="policy-switch" data-key="${key}" data-id="${esc(id)}" ${disabled?'disabled':''} aria-pressed="${id===current}">${esc(name)}</button>`).join('')}</div>`;
}
function domainDirectory(){
  const departments=new Map(domainDepartments);
  return [
    ...permissionActors.map(a=>({id:a.id,kind:'USER',label:a.name,department:departments.get(a.department)||'未分配部门'})),
    ...domainDepartments.map(([id,label])=>({id,kind:'DEPT',label,department:''}))
  ].map(item=>({...item,token:item.kind+'|'+item.id}));
}
function domainSubject(item){
  const s=domainPolicy,key=s.domain+'|'+item.token,override=key+'|'+s.scope;
  const domainOps=s.draft.domainGrants[key]||[];
  const custom=!!s.scope&&Object.hasOwn(s.draft.objectOverrides,override);
  const exceptions=Object.keys(s.draft.objectOverrides).filter(k=>k.startsWith(key+'|'));
  const values=(custom?s.draft.objectOverrides[override]:domainOps).filter(id=>grantOperations().some(([op])=>id===op));
  const listed=s.scope?custom||values.length>0:domainOps.length>0||exceptions.length>0;
  return {...item,key,override,custom,exceptions,domainOps,values,listed};
}
function grantOperations(){return domainOperations.slice(0,domainPolicy.scope?5:7);}
function grantMatches(item,kind,query){
  return (!kind||item.kind===kind)&&[item.label,item.id,item.department].some(value=>value.toLowerCase().includes(query.trim().toLowerCase()));
}
function grantIdentity(item){
  const dept=item.kind==='DEPT';
  return `<span class="grant-identity"><span class="grant-avatar ${dept?'is-dept':''}" aria-hidden="true">${dept?icon('flow'):esc(item.label.slice(-1))}</span><span><b>${esc(item.label)}</b><small>${esc(item.id)}${dept?'':' · '+esc(item.department)}</small></span></span>`;
}
function grantSearch(key,label,value){
  return `<label class="grant-search">${icon('search')}<input type="search" data-grant-search="${key}" aria-label="${label}" placeholder="${label}" value="${esc(value)}"></label>`;
}
function grantRows(){
  const s=domainPolicy,editable=domainCanManage(s.domain);
  const rows=domainDirectory().map(domainSubject).filter(item=>item.listed&&grantMatches(item,s.filter,s.query));
  if(!rows.length)return '<tr><td colspan="5" class="grant-empty">'+(s.query||s.filter?'没有匹配的授权主体，请调整筛选条件。':'当前范围尚未授权给人员或部门。')+'</td></tr>';
  return rows.map(item=>{
    const data=`data-token="${esc(item.token)}"`;
    const inherited=s.scope&&!item.custom;
    const source=s.scope?(inherited?'继承业务域':'对象自定义'):item.exceptions.length?item.exceptions.length+' 个对象自定义':'域级默认';
    const labels=grantOperations().filter(([op])=>item.values.includes(op)).map(([,label])=>label);
    const summary=labels.length===grantOperations().length?'全部操作（'+labels.length+' 项）':labels.join('、')||(s.scope?'未授予操作':'仅单个对象授权');
    const edit=btn(inherited?'自定义':'编辑','grant-edit','grant-button','',data);
    const restore=s.scope&&item.domainOps.length>0;
    const remove=inherited?'':btn(restore?'恢复继承':'移除','grant-remove','grant-button '+(restore?'':'grant-danger'),'',data);
    return `<tr data-grant-row="${esc(item.token)}"><td>${grantIdentity(item)}</td><td>${item.kind==='USER'?'人员':'部门'}</td>
      <td class="grant-summary">${esc(summary)}</td><td>${esc(source)}</td>
      <td>${editable?`<div class="grant-actions">${edit}${remove}</div>`:'只读'}</td></tr>`;
  }).join('');
}
function permissionPlatformView(){
  const s=domainPolicy;
  if(!s.draft)return inf(esc(s.error),'amber');
  const models=objects.filter(o=>o.domain===s.domain);
  if(!models.some(o=>o.id===s.scope))s.scope='';
  const editable=domainCanManage(s.domain),refs=s.draft.inboundReferences[s.domain]||[],choices=domainSources(s.domain);
  const dirty=domainChangedKeys().size>0;
  const list=domainDirectory().map(domainSubject).filter(row=>row.listed);
  const users=list.filter(row=>row.kind==='USER').length;
  return `<div class="policy-work">
    <div class="panel policy-context">${policySelect('当前业务域','domain',(typeof authorizedDomains==='function'?authorizedDomains('MANAGE_GRANTS'):platformDomains()).map(id=>[id,domainTitle(id)]),s.domain)}
      ${policySelect('授权范围','scope',[['','整个业务域'],...models.map(o=>[o.id,o.name+' · '+o.id])],s.scope)}
      <span class="policy-meta">${pill(editable?'可管理本域授权':'只读',editable?'blue':'')}</span></div>
    <section class="panel grant-panel">
      <div class="panel-head grant-toolbar">
        <div class="grant-title"><h3>人员及部门授权</h3><span>${users} 人 · ${list.length-users} 个部门</span></div>
        <div class="grant-tools">${grantSearch('list','搜索姓名、工号或部门',s.query)}
          <select data-policy="filter" aria-label="筛选主体类型">${options([['','全部类型'],['USER','人员'],['DEPT','部门']],s.filter)}</select>
          ${editable?btn('添加人员或部门','grant-add','primary','plus'):''}</div>
      </div>
      <div class="table-wrap"><table class="grant-table"><thead><tr><th>授权主体</th><th>类型</th><th>操作权限</th><th>${s.scope?'权限来源':'对象配置'}</th><th>操作</th></tr></thead>
        <tbody id="grant-rows">${grantRows()}</tbody></table></div>
      <p class="grant-hint">${s.scope?'继承的权限可在本对象单独调整，恢复继承会清除该对象的自定义设置。':'域级授权默认适用于本域全部对象。选择具体对象可查看或调整例外。'}人员和所在部门的权限合并计算。</p>
    </section>
    <section class="panel grant-references"><div class="panel-head"><h3>跨域引用授权</h3></div><div class="panel-body">
      <div><div class="policy-heading"><h4>允许哪些业务域引用${esc(domainTitle(s.domain))}</h4>${editable?btn(refs.length===choices.length?'清空':'全选','domain-refs','sm'):''}</div>
      <div class="policy-refs">${choices.map(id=>`<label><input type="checkbox" data-domain-ref="${esc(id)}" ${refs.includes(id)?'checked':''} ${!editable?'disabled':''}>${esc(domainTitle(id))}</label>`).join('')}</div></div>
      <div><div class="policy-preview"><h4>跨域关联预览</h4><div class="policy-path"><div>${refs.map(id=>`<span>${esc(domainTitle(id))}</span>`).join('')||'未开放引用'}</div><b>→</b><strong>${esc(domainTitle(s.domain))}<small>全部对象，含后续新增</small></strong></div></div>
      <p class="policy-note">建立关系还需源对象的关系维护权限。引用不会授予模型编辑权或实例数据访问权。</p></div>
    </div></section>
    ${policyFooter(s,'domain',dirty)}</div>`;
}
function updateDomain(key,id){
  const s=domainPolicy;
  if(key==='domain'){
    if(!(typeof authorizedDomains==='function'?authorizedDomains('MANAGE_GRANTS'):platformDomains()).includes(id))return;
    s.domain=id;s.scope='';
  }
  if(key==='scope'&&(!id||obj(id)?.domain===s.domain))s.scope=id;
  if(key==='filter'&&['','USER','DEPT'].includes(id))s.filter=id;
  if(key==='domain'||key==='scope'){s.query='';s.filter='';}
}
function grantCandidates(d){
  const subjects=domainDirectory().filter(item=>grantMatches(item,d.kind,d.query)).map(domainSubject);
  subjects.sort((a,b)=>Number(a.listed)-Number(b.listed));
  return subjects.map(item=>`<label class="grant-option"><input type="checkbox" data-grant-pick="${esc(item.token)}" ${item.listed?'disabled':''} ${d.draft.selected.includes(item.token)?'checked':''}>
     ${grantIdentity(item)}${item.listed?'<small>已在列表</small>':''}</label>`).join('')||'<p class="grant-empty">未找到匹配的人员或部门</p>';
}
function grantSelection(d){
  return domainDirectory().filter(item=>d.draft.selected.includes(item.token)).map(item=>`<button type="button" data-action="grant-unpick" data-token="${esc(item.token)}" aria-label="取消选择${esc(item.label)}">${esc(item.label)} ×</button>`).join('');
}
function grantChecks(d){
  return grantOperations().map(([id,label])=>`<label><input type="checkbox" data-domain-op="${id}" ${d.draft.ops.includes(id)?'checked':''}>${label}</label>`).join('');
}
function grantCanApply(d){
  return d.draft.selected.length>0&&(d.draft.ops.length>0||d.mode==='remove'||(d.mode==='edit'&&d.scope&&d.inherits));
}
extraDrawers.domainGrant=function(){
  const d=state.drawer,add=d.mode==='add',remove=d.mode==='remove',row=d.row;
  const restore=remove&&d.scope&&d.inherits;
  const title=add?'添加人员或部门':restore?'恢复业务域权限':remove?'移除授权':d.scope?'自定义对象权限':'编辑授权';
  const scope=domainTitle(d.domain)+' / '+(d.scope?obj(d.scope)?.name:'整个业务域');
  let body=add?`<div class="grant-picker-tabs">${[['USER','人员'],['DEPT','部门']].map(([id,label])=>`<button type="button" class="tab ${d.kind===id?'active':''}" data-action="grant-kind" data-id="${id}" aria-pressed="${d.kind===id}">${label}</button>`).join('')}<span id="grant-count">已选 ${d.draft.selected.length} 项</span></div>
      ${grantSearch('picker',d.kind==='USER'?'搜索姓名、工号或所属部门':'搜索部门名称或编号',d.query)}
      <div class="grant-options" id="grant-options">${grantCandidates(d)}</div>
      <div id="grant-picked" class="grant-picked">${grantSelection(d)}</div>`:grantIdentity(row);
  if(remove){
    const impact=restore?'清除该对象的自定义配置，重新使用该主体的域级权限。':d.scope?'仅移除该主体在当前对象的直接授权。':'移除该主体在本域的直接授权'+(row.exceptions.length?'及 '+row.exceptions.length+' 个对象的自定义配置':'')+'。';
    body+=`<div class="section-gap">${inf(impact+'其他人员或部门的独立授权不受影响。','amber')}</div>`;
  }else{
    body+=`<div class="policy-heading"><h4>${add?'统一授予操作权限':'操作权限'}</h4>${btn(d.draft.ops.length===grantOperations().length?'取消全选':'全选','grant-all','sm','','id="grant-all"')}</div>
      <div class="grant-checks" id="grant-checks">${grantChecks(d)}</div>
      <p class="policy-note">${d.scope&&d.inherits?'自定义设置将覆盖本主体继承的权限。全部取消表示该主体在此对象没有操作权限。':'请至少选择一项操作权限。'}${d.scope?'':'对象默认继承域级操作权限，已配置的对象例外保留。'}</p>`;
  }
  return frame(title,esc(scope),`<div class="grant-editor">${body}</div>`,
    btn(add?'添加到列表':restore?'恢复继承':remove?'确认移除':'应用修改','grant-apply',remove&&!restore?'danger':'primary','',`id="grant-apply" ${grantCanApply(d)?'':'disabled'}`))
    .replace('交互原型 · 保存仅影响当前会话','返回列表后，点击“保存配置”生效');
};
function openGrantEditor(mode,token){
  const s=domainPolicy;
  if(!domainCanManage(s.domain)||!s.draft)return;
  const row=domainDirectory().map(domainSubject).find(item=>item.token===token);
  if(mode!=='add'&&!row?.listed)return;
  if(mode==='remove'&&s.scope&&!row.custom)return;
  const draft={selected:row?[token]:[],ops:row?row.values:['VIEW_MODEL']};
  openDrawer('domainGrant',draft,{mode,row,actor:permissionState.userId,domain:s.domain,scope:s.scope,kind:'USER',query:'',inherits:!!row?.domainOps.length});
}
function applyGrantEditor(){
  const d=state.drawer,s=domainPolicy;
  if(d?.type!=='domainGrant'||!s.draft)return;
  if(!domainCanManage(s.domain)||d.domain!==s.domain||d.scope!==s.scope||d.actor!==permissionState.userId||s.scope&&obj(s.scope)?.domain!==s.domain)return errorDrawer('授权范围或身份已变化，请关闭后重新选择。');
  const rows=domainDirectory().map(domainSubject).filter(item=>d.draft.selected.includes(item.token));
  const ops=grantOperations().map(([op])=>op).filter(op=>d.draft.ops.includes(op));
  if(!grantCanApply(d)||rows.length!==d.draft.selected.length||ops.length!==d.draft.ops.length)return errorDrawer('请选择有效的主体及操作权限。');
  if(d.mode==='add'?rows.some(r=>r.listed):rows.length!==1||rows[0].token!==d.row.token||!rows[0].listed)return errorDrawer('授权主体已变化，请返回列表重新选择。');
  for(const row of rows){
    if(d.mode==='remove'){
      if(s.scope)delete s.draft.objectOverrides[row.override];
      else{
        delete s.draft.domainGrants[row.key];
        for(const key of row.exceptions)delete s.draft.objectOverrides[key];
      }
    }else if(s.scope)s.draft.objectOverrides[row.override]=[...ops];
    else s.draft.domainGrants[row.key]=[...ops];
  }
  if(d.mode==='add'){s.query='';s.filter='';}
  s.error='';closeOverlay(true);render();
}
function refreshGrantEditor(d){
  d.dirty=true;
  document.getElementById('grant-apply').disabled=!grantCanApply(d);
  if(d.mode==='add'){
    document.getElementById('grant-count').textContent='已选 '+d.draft.selected.length+' 项';
    document.getElementById('grant-picked').innerHTML=grantSelection(d);
  }
  document.getElementById('grant-all').textContent=d.draft.ops.length===grantOperations().length?'取消全选':'全选';
}
document.addEventListener('input',e=>{
  const key=e.target.dataset.grantSearch,d=state.drawer;
  if(key==='list'){domainPolicy.query=e.target.value;document.getElementById('grant-rows').innerHTML=grantRows();}
  if(key==='picker'&&d?.type==='domainGrant'){d.query=e.target.value;document.getElementById('grant-options').innerHTML=grantCandidates(d);}
});
document.addEventListener('change',e=>{
  const d=state.drawer,el=e.target,{grantPick,domainOp}=el.dataset;
  if(d?.type!=='domainGrant'||d.mode==='remove'||!domainCanManage(d.domain)||el.disabled)return;
  const toggle=(list,id)=>el.checked?[...new Set([...list,id])]:list.filter(v=>v!==id);
  if(grantPick&&d.mode==='add')d.draft.selected=toggle(d.draft.selected,grantPick);
  else if(domainOp)d.draft.ops=toggle(d.draft.ops,domainOp);
  else return;
  refreshGrantEditor(d);
});
Object.assign(actionsMap,{
  'grant-add':()=>openGrantEditor('add'),
  'grant-edit':el=>openGrantEditor('edit',el.dataset.token),
  'grant-remove':el=>openGrantEditor('remove',el.dataset.token),
  'grant-apply':applyGrantEditor,
  'grant-kind':el=>{
    const d=state.drawer;
    if(d?.type!=='domainGrant'||d.mode!=='add')return;
    d.kind=el.dataset.id;d.query='';drawOverlay();focusOverlay();
  },
  'grant-unpick':el=>{
    const d=state.drawer;
    if(d?.type!=='domainGrant'||d.mode!=='add')return;
    d.draft.selected=d.draft.selected.filter(id=>id!==el.dataset.token);
    document.getElementById('grant-options').innerHTML=grantCandidates(d);refreshGrantEditor(d);
  },
  'grant-all':()=>{
    const d=state.drawer;
    if(d?.type!=='domainGrant'||d.mode==='remove')return;
    d.draft.ops=d.draft.ops.length===grantOperations().length?[]:grantOperations().map(([id])=>id);
    document.getElementById('grant-checks').innerHTML=grantChecks(d);refreshGrantEditor(d);
  }
});
function domainChangedKeys(){
  const s=domainPolicy;
  const changes=new Set();
  for(const part of Object.keys(s.saved)){
    for(const key of new Set([...Object.keys(s.saved[part]),...Object.keys(s.draft[part])])){
      if(JSON.stringify(s.saved[part][key])!==JSON.stringify(s.draft[part][key]))changes.add(key.split('|')[0]);
    }
  }
  return changes;
}
function saveDomains(){
  const s=domainPolicy;
  if(!s.draft||!domainDataValid(s.draft))return;
  const changes=domainChangedKeys();
  for(const id of changes){
    if(!domainCanManage(id))return toast('无权管理该业务域');
    const hasManager=data=>permissionActors.some(a=>domainGranted(id,'MANAGE_GRANTS','',a.id,data));
    if(hasManager(s.saved)&&!hasManager(s.draft)){
      s.error=domainTitle(id)+'至少需要保留一位可管理本域授权的人员。';render();return;
    }
  }
  if(changes.size)policySave(s,domainStoreKey,s.draft,'平台权限');
}
function cancelPolicy(store){if(store.saved){store.draft=structuredClone(store.saved);store.error='';}}
Object.assign(actionsMap,{
  'domain-save':saveDomains,
  'domain-cancel':()=>{cancelPolicy(domainPolicy);render();},
  'domain-refs':()=>{const s=domainPolicy,choices=domainSources(s.domain);if(!domainCanManage(s.domain))return;s.draft.inboundReferences[s.domain]=(s.draft.inboundReferences[s.domain]||[]).length===choices.length?[]:choices;render();}
});

// 在提交时重查实际对象和关系两端，不能只依赖按钮是否可点。
function policyActionAllowed(action,el){
  if(typeof resourceActionAllowed==='function'){
    const result=resourceActionAllowed(action,el);
    if(result!==null)return result;
  }
  const d=state.drawer,id=el?.dataset?.id||state.object;
  if(action==='object-release-relation-revise'){
    const r=d?.type==='relation'?d.draft:d?.target;
    return !!r&&domainCanReference(r.from,r.to);
  }
  if(action==='add-object')return platformDomains().some(domain=>domainAllowed(domain,'CREATE_OBJECT'));
  if(action==='wizard-save'){
    const w=state.wizard;
    return w?.objectAction==='existing'?modelAllowed(w.existingObject,'EDIT_MODEL'):domainAllowed(w?.domain,'CREATE_OBJECT');
  }
  if(action==='delete-object')return modelAllowed(id,'DELETE_MODEL');
  if(action==='confirm-delete-config'){
    if(d?.deleteKind==='object')return modelAllowed(d.target.id,'DELETE_MODEL');
    if(d?.deleteKind==='prop')return modelAllowed(d.owner.object,'EDIT_MODEL');
    if(d?.deleteKind==='relation')return modelAllowed(d.target.from,'MANAGE_RELATION');
  }
  if(action==='add-relation')return objects.some(o=>modelAllowed(o.id,'MANAGE_RELATION'));
  if(['edit-relation','delete-relation'].includes(action)){
    const r=relations[Number(el?.dataset?.index)];
    return r?modelAllowed(r.from,'MANAGE_RELATION'):objects.some(o=>modelAllowed(o.id,'MANAGE_RELATION'));
  }
  if(['save-relation','test-relation','add-relation-condition','delete-relation-condition'].includes(action)){
    const r=d?.draft,old=relations[d?.index];
    return !!r&&(!old||modelAllowed(old.from,'MANAGE_RELATION'))&&domainCanReference(r.from,r.to);
  }
  if(/^(add|edit|delete|save)-(prop|semantic)$|^object-release-/.test(action))return modelAllowed(d?.objectId||state.object,'EDIT_MODEL');
  if(/^(save|edit|delete)-capability$|^pipeline-sync-/.test(action)){
    const target=ability(el?.dataset?.id||d?.draft?.id)?.object||d?.draft?.object;
    if(target==='PermissionList'||d?.draft?.object==='PermissionList')return permissionCanEdit();
    if(target&&obj(target))return modelAllowed(target,'EDIT_MODEL')&&(!d?.draft?.object||modelAllowed(d.draft.object,'EDIT_MODEL'));
  }
  return permissionCanEdit();
}
function requirePolicyAction(action,el){
  if(policyActionAllowed(action,el))return true;
  const message=action.includes('connector')||action.startsWith('system-verify')?'当前身份不能配置此连接，请联系本体平台管理员加入系统连接器管理人员名单。':action.includes('relation')?'请检查源对象的关系维护权限和目标业务域的跨域引用授权。':'当前用户没有此项操作权限，请检查业务域及对象授权。';
  if(state.drawer)errorDrawer(message);else if(state.wizard)errorWizard(message);else toast(message);
  return false;
}
