/* 行断言只在内存中计算，不向第三方清单写入派生记录。 */
'use strict';
const orgRelations=[['DIRECT_MANAGER','直属领导'],['DEPARTMENT_MANAGER','所属部门负责人']];
const orgHeads={D01:'HZ003',D02:'HZ006',D03:'HZ002',D04:'HZ004'};
const productLines=[{id:'PL01',name:'网络摄像机',department:'L2-01'},{id:'PL02',name:'智能终端',department:'L2-02'}];
const level2Heads={'L2-01':'HZ007','L2-02':'HZ008'};
const assertionSamples={
  Team:[{teamCode:'T001',teamName:'研发一组',projectCode:'P001',member_ids:['HZ001'],leader_id:'HZ002'}],
  Process:[{processCode:'F001',processName:'项目立项流程',projectCode:'P001',applicant_id:'HZ001',approver_ids:['HZ002'],cc_user_ids:['HZ003']}]
};
function seedAssertionModels(){
  const people=(label,id,value)=>prop(label,id,'文本','组织与业务样例',id,value,{
    identityType:Array.isArray(value)?'USER_ID_LIST':'USER_ID',authorizationEligible:true,
    definition:Array.isArray(value)?'可用于行权限断言的人员编号集合':'可用于行权限断言的人员编号'
  });
  const project=obj('Project');
  project.props.push(people('项目负责人','owner_id','HZ002'),people('项目创建人','creator_id','HZ001'),
    prop('关联产品线','product_line_id','文本','业务样例','PRODUCT_LINE_ID','PL01',{identityType:'PRODUCT_LINE_ID',authorizationEligible:true,definition:'产品线编号，用于按所属二级部门确定领导'}));
  permissionProjectRecords.push({projectCode:'P001',projectName:'硬件开发项目'});
  project.count=permissionProjectRecords.length;
  for(const record of permissionProjectRecords)Object.assign(record,{owner_id:'HZ002',creator_id:'HZ001',product_line_id:record.projectCode==='P02'?'PL02':'PL01'});
  ability('irdms.queryProjects').maps.push(outputMap('OWNER_ID','Project.owner_id'),outputMap('CREATOR_ID','Project.creator_id'),outputMap('PRODUCT_LINE_ID','Project.product_line_id'));
  const definitions=[
    ['Team','项目团队','teamCode','团队编号','teamName','团队名称',[['团队成员','member_ids'],['团队负责人','leader_id']]],
    ['Process','流程单','processCode','流程编号','processName','流程名称',[['申请人','applicant_id'],['审批人','approver_ids'],['抄送人','cc_user_ids']]]
  ];
  for(const [id,label,key,keyName,title,titleName,fields] of definitions){
    const row=assertionSamples[id][0];
    const props=[prop(keyName,key,'文本','业务样例',key,row[key],{key:true,required:true}),
      prop(titleName,title,'文本','业务样例',title,row[title],{display:true}),
      prop('项目编码','projectCode','文本','业务样例','projectCode',row.projectCode),
      ...fields.map(([name,k])=>people(name,k,row[k]))];
    objects.push(sharedObject(id,label,'项目行权限演示，按人员编号匹配当前登录人。',props));
    const resource='DEMO_'+id.toUpperCase();
    connector('irdms').configs.database.tables.push({name:resource,description:label+'（模拟）'});
    capabilities.push({id:'irdms.demo'+id,name:'查询'+label+'（模拟）',connector:'irdms',object:id,connectionType:'database',method:'数据库查询',resource,tables:[resource],params:[[key,keyName,'否']],maps:props.map(p=>outputMap(p.id,id+'.'+p.id)),description:'人员属性与组织关系断言演示',revision:1});
  }
  for(const [from,to,label,card] of [['Team','Project','团队所属项目','多对一（N:1）'],['Project','Process','项目包含流程单','一对多（1:N）']]){
    relations.push({id:'demo.'+from+'.'+to,name:label,from,to,card,method:'字段关联',left:'projectCode',right:'projectCode',relationType:'business',permissionInheritance:{enabled:true,parentSide:'from',actions:['VIEW']}});
  }
}
seedAssertionModels();
const assertionDemoBefore=permissionDemoRecords;
permissionDemoRecords=id=>Object.hasOwn(assertionSamples,id)?assertionSamples[id]:assertionDemoBefore(id);
function assertionSampleResponse(c,params={}){
  if(!c||!Object.hasOwn(assertionSamples,c.object)||c.id!=='irdms.demo'+c.object)return;
  const key=obj(c.object)?.props.find(p=>p.key)?.id;
  return {items:structuredClone(assertionSamples[c.object].filter(r=>!params[key]||r[key]===params[key]))};
}
const assertionCallBefore=callCapability,assertionPipelineBefore=capabilityPipelineSample;
callCapability=function(id,params={},failure='正常',fixture,sample){
  return assertionCallBefore(id,params,failure,fixture,sample===undefined?assertionSampleResponse(ability(id),params):sample);
};
capabilityPipelineSample=c=>assertionSampleResponse(c)||assertionPipelineBefore(c);

const assertionStoreKey='ontology-row-assertions-v1';
const assertionDefaults={version:2,rules:[
  {objectType:'Team',permissionType:'READ',assertionType:'ATTRIBUTE',attributeIds:['member_ids']},
  {objectType:'Team',permissionType:'READ',assertionType:'ORGANIZATION',bindings:[{attributeId:'member_ids',relations:['DIRECT_MANAGER']}]},
  {objectType:'Process',permissionType:'READ',assertionType:'ATTRIBUTE',attributeIds:['applicant_id','approver_ids','cc_user_ids']}
]};
function eligiblePeople(id){
  return (obj(id)?.props||[]).filter(p=>p.authorizationEligible===true&&['USER_ID','USER_ID_LIST'].includes(p.identityType));
}
// 可选关系来自属性的身份语义。普通文本不能直接用于组织授权。
function orgOptions(p){
  if(!p?.authorizationEligible)return [];
  if(p.identityType==='PRODUCT_LINE_ID')return [['LINE_LEVEL2_HEAD','所属二级部门领导']];
  return ['USER_ID','USER_ID_LIST'].includes(p.identityType)?orgRelations:[];
}
function orgFields(id){return (obj(id)?.props||[]).filter(p=>orgOptions(p).length);}
function assertionKey(r){return [r.objectType,r.permissionType,r.assertionType].join('|');}
function migrateAssertions(data){
  if(data?.version!==1||!Array.isArray(data.rules))return data;
  return {version:2,rules:data.rules.map(r=>{
    if(r?.assertionType!=='ORGANIZATION'||!Array.isArray(r.attributeIds))return r;
    const {attributeIds,organizationRelation,...base}=r;
    return {...base,bindings:attributeIds.map(attributeId=>({attributeId,relations:[organizationRelation]}))};
  })};
}
function assertionValid(data){
  if(data?.version!==2||!Array.isArray(data.rules))return false;
  const seen=new Set();
  const validList=(items,allowed)=>Array.isArray(items)&&items.length>0&&new Set(items).size===items.length&&items.every(id=>allowed.includes(id));
  for(const r of data.rules){
    if(!r?.objectType||!['READ','EDIT'].includes(r.permissionType)||!['ATTRIBUTE','ORGANIZATION'].includes(r.assertionType)||seen.has(assertionKey(r)))return false;
    seen.add(assertionKey(r));
    if(r.assertionType==='ATTRIBUTE'){
      if(!validList(r.attributeIds,eligiblePeople(r.objectType).map(p=>p.id)))return false;
    }else{
      const fields=orgFields(r.objectType);
      if(!Array.isArray(r.bindings)||!validList(r.bindings.map(b=>b?.attributeId),fields.map(p=>p.id)))return false;
      for(const b of r.bindings){
        const p=fields.find(f=>f.id===b.attributeId);
        if(!validList(b.relations,orgOptions(p).map(([id])=>id)))return false;
      }
    }
  }
  return true;
}
const assertionPolicy={...readPolicy(assertionStoreKey,assertionDefaults,data=>assertionValid(migrateAssertions(data))),object:'Team',action:'READ',type:'ATTRIBUTE',query:''};
assertionPolicy.saved=migrateAssertions(assertionPolicy.saved);
assertionPolicy.draft=structuredClone(assertionPolicy.saved);
function resetAssertionDraft(){cancelPolicy(assertionPolicy);}
function assertionRuntime(){return {rules:assertionPolicy.saved?.rules||[],samples:assertionSamples,actors:permissionActors,heads:orgHeads,lines:productLines,level2:level2Heads};}
function applicableAssertions(id,action){
  const type=({VIEW:'READ',EDIT:'EDIT'})[action];
  return assertionRuntime().rules.filter(r=>r.objectType===id&&r.permissionType===type);
}
function assertionTarget(id,relation){
  if(typeof id!=='string'||!id)return;
  if(relation==='LINE_LEVEL2_HEAD'){
    const line=productLines.find(l=>l.id===id);
    return line&&level2Heads[line.department];
  }
  const person=permissionActors.find(a=>a.id===id);
  if(!person)return;
  if(!relation)return person.id;
  if(relation==='DIRECT_MANAGER')return person.manager;
  if(relation==='DEPARTMENT_MANAGER')return orgHeads[person.department];
}
function assertionDecision(ctx,row,frame){
  if(ctx.ontologyId!=='workspace'||!permissionTypes.some(t=>t.enabled&&t.permissionTypeId===ctx.action))return;
  for(const rule of applicableAssertions(ctx.object,ctx.action)){
    if(!assertionValid({version:2,rules:[rule]}))continue;
    const org=rule.assertionType==='ORGANIZATION';
    const pairs=org?rule.bindings:rule.attributeIds.map(attributeId=>({attributeId,relations:[null]}));
    for(const binding of pairs){
      const p=obj(ctx.object).props.find(v=>v.id===binding.attributeId),value=row[p.id];
      const ids=p.identityType==='USER_ID_LIST'?(Array.isArray(value)?value:[]):[value];
      for(const rel of binding.relations){
        if(!ids.some(id=>assertionTarget(id,rel)===ctx.userId))continue;
        const reason=(org?'组织关系断言 · ':'属性断言 · ')+p.name+(org?' → '+orgOptions(p).find(([id])=>id===rel)[1]:'');
        if(ctx.property)return permissionDerivedField(ctx,frame,[],[]);
        return {allowed:true,reason,steps:[{label:reason,allowed:true}],matched:[]};
      }
    }
  }
}
function assertionDrawer(){return state.drawer?.type==='assertionConfig'?state.drawer:null;}
function assertionDraft(){return assertionDrawer()?.draft||assertionPolicy.draft;}
function draftAssertion(type=assertionPolicy.type){
  const s=assertionPolicy,base={objectType:s.object,permissionType:s.action,assertionType:type};
  return assertionDraft().rules.find(r=>assertionKey(r)===assertionKey(base))||{...base,...(type==='ORGANIZATION'?{bindings:[]}:{attributeIds:[]})};
}
function writeAssertion(next){
  const s=assertionPolicy;
  if(!assertionDraft()||!modelAllowed(s.object,'CONFIGURE_ROW_POLICY'))return;
  const active=(next.bindings||next.attributeIds).length;
  if(active&&!assertionValid({version:2,rules:[next]}))return;
  const index=assertionDraft().rules.findIndex(item=>assertionKey(item)===assertionKey(next));
  if(index>=0)assertionDraft().rules.splice(index,1,...(active?[next]:[]));
  else if(active)assertionDraft().rules.push(next);
  s.error='';
}
function setAssertion(ids){
  if(assertionPolicy.type!=='ATTRIBUTE')return;
  writeAssertion({...draftAssertion(),attributeIds:eligiblePeople(assertionPolicy.object).map(p=>p.id).filter(id=>ids.includes(id))});
}
function toggleOrgRelation(field,relation,checked){
  const s=assertionPolicy;
  if(s.type!=='ORGANIZATION'||(assertionDrawer()&&!selectedAssertionFields().some(p=>p.id===field)))return;
  const rule=draftAssertion(),fields=orgFields(s.object);
  if(!orgOptions(fields.find(p=>p.id===field)).some(([id])=>id===relation))return;
  const bindings=fields.flatMap(p=>{
    const previous=rule.bindings.find(b=>b.attributeId===p.id)?.relations||[];
    const relations=orgOptions(p).map(([id])=>id).filter(id=>p.id===field&&id===relation?checked:previous.includes(id));
    return relations.length?[{attributeId:p.id,relations}]:[];
  });
  writeAssertion({...rule,bindings});
}
function changedRules(){
  const s=assertionPolicy;
  const before=new Map(s.saved.rules.map(r=>[assertionKey(r),r])),after=new Map(assertionDraft().rules.map(r=>[assertionKey(r),r]));
  return [...new Set([...before.keys(),...after.keys()])].filter(k=>JSON.stringify(before.get(k))!==JSON.stringify(after.get(k))).map(k=>after.get(k)||before.get(k));
}
function saveAssertions(){
  const s=assertionPolicy;
  if(!assertionDraft()||!assertionValid(assertionDraft())){s.error='基础属性或组织关系已失效，请检查规则。';render();return;}
  const changes=changedRules();
  if(changes.some(r=>!modelAllowed(r.objectType,'CONFIGURE_ROW_POLICY')))return toast('没有对应对象的断言配置权限');
  if(!changes.length)return;
  const drawer=assertionDrawer();
  if(drawer&&(drawer.readonly||drawer.actor!==permissionState.userId||changes.some(r=>r.objectType!==s.object)))return errorDrawer('授权范围已变化，请重新打开配置。');
  policySave(s,assertionStoreKey,assertionDraft(),'行权限断言');
  if(drawer){
    if(s.error)return errorDrawer(s.error);
    closeOverlay(true);resetAssertionDraft();s.query='';render();
  }
}
function assertionPreview(rule,short=false){
  const fields=orgFields(rule.objectType);
  const parts=rule.assertionType==='ATTRIBUTE'?fields.filter(p=>rule.attributeIds.includes(p.id)).map(p=>p.name+(short?'':(p.identityType==='USER_ID'?' 等于 ':' 包含 ')+'当前登录用户')):
    rule.bindings.map(b=>{
      const p=fields.find(f=>f.id===b.attributeId);
      return (p?.name||b.attributeId)+' → '+b.relations.map(id=>orgOptions(p).find(([key])=>id===key)?.[1]||'关系失效').join(' 或 ');
    });
  return parts.length?parts.map(esc).join(short?'、':'<b class="policy-or">或</b>'):'<span class="muted">未配置</span>';
}
function assertionTest(object,action='VIEW'){
  const sample={Team:'T001',Project:'P001',Process:'F001'}[object];
  if(!sample)return;
  Object.assign(permissionState.preview,{object,key:sample,property:'',action});
  permissionState.section='data';permissionState.tab='preview';
  actionsMap['permission-check']();
}
function assertionModels(){
  const s=assertionPolicy,summary=permissionObjectConfiguration();
  const lists=new Set(permissionState.rows.map(r=>r.resourceObject));
  return objects.filter(o=>summary.has(o.id)&&(modelAllowed(o.id,'VIEW_MODEL')||modelAllowed(o.id,'CONFIGURE_ROW_POLICY'))).map(o=>{
    const rules=s.draft.rules.filter(r=>r.objectType===o.id),sources=[];
    if(lists.has(o.id))sources.push('权限清单');
    if(summary.get(o.id).inherited)sources.push('关系传播');
    return {o,rules,sources,eligible:orgFields(o.id).length>0};
  }).sort((a,b)=>Number(b.eligible)-Number(a.eligible));
}
function assertionChoices(){
  return assertionModels().filter(({o,eligible,rules})=>eligible&&!rules.length&&modelAllowed(o.id,'CONFIGURE_ROW_POLICY'));
}
function assertionRows(models=assertionModels()){
  const q=assertionPolicy.query.trim().toLowerCase();
  return models.filter(({o,rules})=>rules.length&&(o.name+' '+o.id+' '+domainTitle(o.domain)).toLowerCase().includes(q)).map(({o,rules,sources})=>{
    const cell=type=>rules.filter(r=>r.assertionType===type).map(r=>`<div class="assert-value"><b>${r.permissionType==='READ'?'查看':'编辑'}</b><span>${assertionPreview(r,true)}</span></div>`).join('')||'<span class="muted">—</span>';
    return `<tr><td><strong>${esc(o.name)}</strong><small>${esc(o.id)} · ${esc(domainTitle(o.domain))}</small></td>
      <td>${cell('ATTRIBUTE')}</td><td>${cell('ORGANIZATION')}</td><td>${sources.join('、')||'—'}</td>
      <td>${btn(modelAllowed(o.id,'CONFIGURE_ROW_POLICY')?'配置':'查看','assertion-open','sm','',`data-id="${esc(o.id)}"`)}</td></tr>`;
  }).join('')||`<tr><td colspan="5" class="grant-empty">${q?'没有匹配的本体对象':'暂无已配置断言的对象'}</td></tr>`;
}
function assertionView(){
  const s=assertionPolicy;
  if(!s.draft)return inf('已保存的断言无效或无法读取，未使用该配置授权。请检查本地存储。','amber');
  const models=assertionModels().filter(m=>m.rules.length);
  return `<div class="policy-work"><section class="panel assertion-list">
    <div class="panel-head grant-toolbar"><div class="grant-title"><h3>本体对象权限</h3><span>${models.length} 个对象已配置断言</span></div>
    <div class="grant-tools">${grantSearch('assertions','搜索对象名称、标识或业务域',s.query)}
    ${btn('导出 JSON','assertion-export','','',s.draft.rules.every(r=>modelAllowed(r.objectType,'CONFIGURE_ROW_POLICY'))?'':'disabled')}
    ${btn('添加对象','assertion-add','primary','plus',assertionChoices().length?'':'disabled title="暂无可添加的对象"')}</div></div>
    <div class="table-wrap"><table class="assert-table"><thead><tr><th>本体对象</th><th>属性断言</th><th>组织关系断言</th><th>其他权限来源</th><th>操作</th></tr></thead><tbody id="assert-rows">${assertionRows(models)}</tbody></table></div>
    <p class="grant-hint">仅列出已配置断言的对象。查看和编辑权限分别配置，同一对象只统计一次。</p></section></div>`;
}
function openAssertionDrawer(id=''){
  const s=assertionPolicy;
  if(!s.draft||!(id?assertionModels().some(m=>m.o.id===id&&m.rules.length):assertionChoices().length))return;
  Object.assign(s,{object:id,action:'READ',type:'ATTRIBUTE',error:''});
  openDrawer('assertionConfig',s.draft,{adding:!id,readonly:!!id&&!modelAllowed(id,'CONFIGURE_ROW_POLICY'),actor:permissionState.userId,extra:{READ:[],EDIT:[]},menu:false});
}
function selectedAssertionFields(){
  const s=assertionPolicy,ids=draftAssertion('ATTRIBUTE').attributeIds;
  const bound=draftAssertion('ORGANIZATION').bindings.map(b=>b.attributeId);
  return orgFields(s.object).filter(p=>ids.includes(p.id)||bound.includes(p.id)||assertionDrawer()?.extra[s.action].includes(p.id));
}
function assertionPicker(d){
  const s=assertionPolicy,fields=orgFields(s.object),direct=draftAssertion('ATTRIBUTE').attributeIds;
  const selected=selectedAssertionFields(),has=p=>selected.some(v=>v.id===p.id);
  return `<div class="assert-picker"><span class="policy-caption">对象属性（可多选）</span>
    <button type="button" class="assert-trigger" data-action="assertion-menu" aria-expanded="${d.menu}" aria-label="选择对象属性" ${d.readonly?'disabled':''}>
    ${selected.map(p=>`<span>${esc(p.name)}${direct.includes(p.id)?'':' · 仅组织推导'}</span>`).join('')||'请选择对象属性'}<b>${d.menu?'⌃':'⌄'}</b></button>
    ${d.menu?`<div class="assert-options" role="group" aria-label="对象属性">${fields.map(p=>`<label><input type="checkbox" data-assertion-field="${esc(p.id)}" ${has(p)?'checked':''}>${esc(p.name)}<small>${p.identityType==='PRODUCT_LINE_ID'?'仅用于组织推导':p.identityType==='USER_ID_LIST'?'多值人员':'单值人员'}</small></label>`).join('')}</div>`:''}</div>
    <p class="policy-note">人员属性直接匹配当前登录人。非人员属性仅用于组织推导。取消选中属性会一并移除它的组织关系。</p>`;
}
function orgEditor(rule,edit){
  const fields=selectedAssertionFields();
  if(!fields.length)return '<p class="grant-empty">请先在“属性断言”中选择对象属性</p>';
  return `<div class="org-grid"><div class="org-head"><b>基础属性</b><b>组织关系（可多选）</b></div>${fields.map(p=>{
    const selected=rule.bindings.find(b=>b.attributeId===p.id)?.relations||[];
    return `<div class="org-pair"><div><strong>${esc(p.name)}</strong><small>${esc(p.id)}</small></div>
      <div>${orgOptions(p).map(([id,label])=>`<label><input type="checkbox" aria-label="${esc(p.name+' · '+label)}" data-org-field="${esc(p.id)}" data-org-relation="${id}" ${selected.includes(id)?'checked':''} ${edit?'':'disabled'}>${label}</label>`).join('')}</div></div>`;
  }).join('')}</div><p class="policy-note">已带入当前权限类型的所选属性。各行独立选择，未勾选关系的属性不产生组织授权。</p>`;
}
extraDrawers.assertionConfig=function(){
  const d=assertionDrawer(),s=assertionPolicy,org=s.type==='ORGANIZATION';
  const choices=d.adding?[['','请选择本体对象'],...assertionChoices().map(({o})=>[o.id,o.name+' · '+o.id])]:[[s.object,name(s.object)]];
  const body=`<div class="assert-editor">${policySelect('本体对象','assertObject',choices,s.object,!d.adding||d.dirty)}
    ${s.object?`<span class="policy-caption">权限类型</span>${policySwitch('权限类型','action',[['READ','查看'],['EDIT','编辑']],s.action)}
    <div class="assert-tabs">${policySwitch('断言方式','type',[['ATTRIBUTE','属性断言'],['ORGANIZATION','组织关系断言']],s.type)}</div>
    ${org?orgEditor(draftAssertion(),!d.readonly):assertionPicker(d)}
    <div class="policy-preview" aria-live="polite"><h4>规则预览 · ${s.action==='READ'?'查看':'编辑'}</h4>
    <p>属性断言　${assertionPreview(draftAssertion('ATTRIBUTE'))}</p><p>组织关系　${assertionPreview(draftAssertion('ORGANIZATION'))}</p></div>
    ${!d.adding&&!d.dirty?btn('校验已保存的规则','assertion-preview','sm','shield'):''}`:'<p class="policy-note">可选择有授权属性且尚未配置断言的对象。</p>'}</div>`;
  const empty=s.object&&!d.draft.rules.some(r=>r.objectType===s.object);
  const pending=['READ','EDIT'].find(action=>d.extra[action].some(id=>!d.draft.rules.some(r=>r.objectType===s.object&&r.permissionType===action&&r.bindings?.some(b=>b.attributeId===id))));
  const hint=pending?'<p class="policy-note">请为'+(pending==='READ'?'查看':'编辑')+'权限下的关联产品线选择组织关系，或取消选择该属性。</p>':'';
  return frame(d.adding?'添加对象':d.readonly?'查看对象权限':'配置对象权限','属性与组织关系断言',body+hint,d.readonly?'':btn(empty&&!d.adding?'移除对象断言':'保存配置','assertion-save',empty&&!d.adding?'danger':'primary','',changedRules().length&&!pending?'':'disabled'))
    .replace('保存仅影响当前会话','保存到当前浏览器');
};
function pickAssertionField(id,checked){
  const d=assertionDrawer(),s=assertionPolicy,p=orgFields(s.object).find(f=>f.id===id);
  if(!d||d.readonly||!p||s.type!=='ATTRIBUTE')return;
  const direct=draftAssertion(),org=draftAssertion('ORGANIZATION');
  if(p.identityType==='PRODUCT_LINE_ID')d.extra[s.action]=checked?[...new Set([...d.extra[s.action],id])]:d.extra[s.action].filter(v=>v!==id);
  else setAssertion(checked?[...direct.attributeIds,id]:direct.attributeIds.filter(v=>v!==id));
  if(!checked)writeAssertion({...org,bindings:org.bindings.filter(b=>b.attributeId!==id)});
}
function refreshAssertionDrawer(){
  const d=assertionDrawer();
  d.error='';d.dirty=!!changedRules().length||Object.values(d.extra).some(ids=>ids.length);
  drawOverlay();
}
document.addEventListener('input',e=>{
  if(e.target.dataset.grantSearch!=='assertions')return;
  assertionPolicy.query=e.target.value;
  document.getElementById('assert-rows').innerHTML=assertionRows();
});
function updatePolicy(key,id){
  const s=assertionPolicy,d=assertionDrawer();
  if(['scope','domain','filter'].includes(key))updateDomain(key,id);
  if(key==='assertObject'&&d?.adding&&(!id||assertionChoices().some(m=>m.o.id===id))){
    d.draft=structuredClone(s.draft);d.extra={READ:[],EDIT:[]};
    Object.assign(s,{object:id,action:'READ',type:'ATTRIBUTE'});
  }
  if(key==='action'&&['READ','EDIT'].includes(id))s.action=id;
  if(key==='type'&&['ATTRIBUTE','ORGANIZATION'].includes(id))s.type=id;
  if(d)d.menu=false;
}
Object.assign(actionsMap,{
  'assertion-add':()=>openAssertionDrawer(),
  'assertion-open':el=>openAssertionDrawer(el.dataset.id),
  'assertion-menu':()=>{const d=assertionDrawer();if(d&&!d.readonly){d.menu=!d.menu;drawOverlay();}},
  'policy-switch':el=>{updatePolicy(el.dataset.key,el.dataset.id);assertionDrawer()?refreshAssertionDrawer():render();},
  'assertion-test':el=>assertionTest(el.dataset.id),
  'assertion-preview':()=>{if(assertionDrawer())closeOverlay(true);assertionTest(assertionPolicy.object,assertionPolicy.action==='READ'?'VIEW':'EDIT');},
  'assertion-save':saveAssertions,
  'assertion-cancel':()=>{if(assertionDrawer())closeOverlay(true);resetAssertionDraft();render();},
  'assertion-all':()=>{const fields=eligiblePeople(assertionPolicy.object);setAssertion(fields.length===draftAssertion().attributeIds.length?[]:fields.map(p=>p.id));render();},
  'assertion-export':()=>{
    const data=assertionPolicy.draft;
    if(!assertionValid(data)||!data.rules.every(r=>modelAllowed(r.objectType,'CONFIGURE_ROW_POLICY')))return toast('请检查断言配置及导出权限');
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='ontology-row-assertions.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
});
document.addEventListener('change',e=>{
  const el=e.target,{policy,domainRef,assertionField}=el.dataset;
  const toggle=(list,id)=>el.checked?[...new Set([...list,id])]:list.filter(v=>v!==id);
  if(el.dataset.orgRelation){
    toggleOrgRelation(el.dataset.orgField,el.dataset.orgRelation,el.checked);
    assertionDrawer()?refreshAssertionDrawer():render();
    document.querySelector?.('[data-org-field="'+CSS.escape(el.dataset.orgField)+'"][data-org-relation="'+CSS.escape(el.dataset.orgRelation)+'"]')?.focus({preventScroll:true});
    return;
  }
  if(policy)updatePolicy(policy,el.value);
  else if(domainRef&&domainCanManage(domainPolicy.domain)&&domainSources(domainPolicy.domain).includes(domainRef)){
    domainPolicy.draft.inboundReferences[domainPolicy.domain]=toggle(domainPolicy.draft.inboundReferences[domainPolicy.domain]||[],domainRef);
  }else if(assertionField)pickAssertionField(assertionField,el.checked);
  else return;
  if(domainPolicy.draft)domainPolicy.error='';
  assertionDrawer()?refreshAssertionDrawer():render();
  if(document.querySelector&&globalThis.CSS){
    const attr=policy?'data-policy':domainRef?'data-domain-ref':'data-assertion-field';
    document.querySelector('['+attr+'="'+CSS.escape(policy||domainRef||assertionField)+'"]')?.focus({preventScroll:true});
  }
});
render();
