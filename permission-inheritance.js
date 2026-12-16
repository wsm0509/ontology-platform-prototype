/* 权限传播属于关系定义。仅在本地权限预览执行，不连接真实系统。 */
'use strict';
const permissionProjectRecords=[{projectCode:'P01',projectName:'项目 P01'},{projectCode:'P02',projectName:'项目 P02'}];
const permissionProjectAccessRows=[{USER_CODE:'HZ002',PROJECT_CODE:'P02'}];
const permissionRelationAttributeBefore=relationAttributeIssue;
function isBusinessRelation(r){return !r.relationType||r.relationType==='business';}
function businessRelations(){return relations.filter(isBusinessRelation);}
function permissionProjectRelation(){return relations.find(r=>r.id==='permission.project-release');}
function permissionRelationEnds(r){const p=r.permissionInheritance||{},parent=p.parentSide==='to'?r.to:r.from,child=p.parentSide==='to'?r.from:r.to;return {parent,child};}
function permissionRelationPolicy(r){return {enabled:false,parentSide:'from',actions:['VIEW'],...r.permissionInheritance,...(isBusinessRelation(r)?{}:{enabled:false})};}
function permissionParentRelations(objectId,action){return relations.filter(r=>{const p=permissionRelationPolicy(r);return p.enabled&&Array.isArray(p.actions)&&p.actions.includes(action)&&permissionRelationEnds(r).child===objectId;});}
function permissionRelationIssue(r,index=state.drawer?.type==='relation'?state.drawer.index:-1){
 if(!isBusinessRelation(r))return '独立权限关系类型已移除，请明确业务关系后配置传播。';
 const p=permissionRelationPolicy(r);if(typeof p.enabled!=='boolean')return '权限传播开关须为明确的开启或关闭。';if(!p.enabled)return '';
 const fieldIssue=permissionRelationAttributeBefore(r);if(fieldIssue)return fieldIssue;
 if(!['from','to'].includes(p.parentSide)||r.from===r.to)return '请选择关系两端不同的权限父对象与子对象。';
 if(!['字段关联','身份引用'].includes(r.method))return '本地传播请使用字段关联或身份引用；API／中间表需真实关联取数支持。';
 if(!Array.isArray(p.actions)||!p.actions.length||new Set(p.actions).size!==p.actions.length||p.actions.some(id=>!permissionTypes.some(t=>t.permissionTypeId===id)))return '请勾选有效的传播操作。';
 const {parent,child}=permissionRelationEnds(r);
 for(const action of p.actions){const next=relations.filter((x,i)=>i!==index&&permissionRelationPolicy(x).enabled&&permissionRelationPolicy(x).actions?.includes(action)),seen=new Set(),queue=[child];while(queue.length){const id=queue.shift();if(id===parent)return '同一操作的权限父子关系形成循环，不能保存。';if(seen.has(id))continue;seen.add(id);for(const x of next){const ends=permissionRelationEnds(x);if(ends.parent===id)queue.push(ends.child);}}}
 return '';
}
function permissionEvaluationFrame(rows=permissionState.rows){return {grants:permissionPrepareRows(structuredClone(rows)),records:new Map()};}
function permissionEvaluationRecords(frame,id){if(!frame.records.has(id)){const rows=permissionDemoRecords(id);if(!Array.isArray(rows))throw Error('实例来源未返回列表');frame.records.set(id,structuredClone(rows));}return frame.records.get(id);}
function permissionRelationEqual(a,b){if(a===undefined||a===null||a===''||b===undefined||b===null||b==='')return false;if(Array.isArray(a))return a.some(v=>permissionRelationEqual(v,b));if(Array.isArray(b))return b.some(v=>permissionRelationEqual(a,v));return typeof a===typeof b&&a===b;}
function permissionRelationParents(r,childRecord,frame){
 const p=permissionRelationPolicy(r),{parent}=permissionRelationEnds(r),matches=relationMatches(r),rows=permissionEvaluationRecords(frame,parent);
 return rows.filter(parentRecord=>{const from=p.parentSide==='from'?parentRecord:childRecord,to=p.parentSide==='from'?childRecord:parentRecord;return matches.every(m=>permissionRelationEqual(from[m.left],to[m.right]))&&relationFilters(r).every(f=>to[f.field]!==undefined&&String(to[f.field])===String(f.value??'').trim());});
}
function permissionRelationSingleParent(r){const p=permissionRelationPolicy(r);return r.card?.includes('1:1')||p.parentSide==='from'&&r.card?.includes('1:N')||p.parentSide==='to'&&r.card?.includes('N:1');}
// 已由断言或传播取得行权限。只检查本次投影以及属性级拒绝，不写入权限清单。
function permissionDerivedField(ctx,frame,matched,inherited){
 const derived={ontologyId:ctx.ontologyId,subjectType:'USER',subjectId:ctx.userId,permissionTypeId:ctx.action,resourceObject:ctx.object,resourceKind:'OBJECT',instanceScope:'INSTANCE',resourceKey:ctx.key,resourceProperty:'',effect:'ALLOW',status:'ACTIVE',sourceRecordId:'derived-access'};
 const field=permissionMatchPrepared([...frame.grants,derived],ctx);
 return {...field,matched:[...matched,...field.matched.filter(g=>g!==derived)],inherited};
}
function permissionEffectiveDecision(input,record,frame=permissionEvaluationFrame(),visiting=new Set()){
 const actor=permissionActors.find(a=>a.id===permissionState.userId),ctx={...input,userId:permissionState.userId,principals:actor?['DEPARTMENT:'+actor.department]:[]};
 const failed=reason=>({allowed:false,reason,matched:[],steps:[],error:reason});
 const unready=permissionSourceReady();if(unready)return failed(unready);
 const o=obj(ctx.object),key=o?.props.find(p=>p.key)?.id;if(!o||!key)return failed('对象标识或唯一编号无效');
 const objectDecision=permissionMatchPrepared(frame.grants,{...ctx,property:''});
 if(objectDecision.allowed)return ctx.property?permissionMatchPrepared(frame.grants,ctx):objectDecision;
 if(objectDecision.reason!=='未命中有效授权，默认拒绝')return objectDecision;
 const visit=JSON.stringify([ctx.object,ctx.key,ctx.action]);if(visiting.has(visit)||visiting.size>=12)return {allowed:false,reason:'继承路径循环或超限，默认拒绝',matched:[],steps:[]};
 const nextVisit=new Set(visiting);nextVisit.add(visit);
 try{
  const childRecord=record||permissionEvaluationRecords(frame,ctx.object).find(row=>row[key]===ctx.key);if(!childRecord||childRecord[key]!==ctx.key)return objectDecision;
  if(typeof assertionDecision==='function'){
   const direct=assertionDecision(ctx,childRecord,frame);
   if(direct)return direct;
  }
  for(const r of permissionParentRelations(ctx.object,ctx.action)){
   const issue=permissionRelationIssue(r,relations.indexOf(r));if(issue)return failed(issue);
   const parents=permissionRelationParents(r,childRecord,frame);if(permissionRelationSingleParent(r)&&parents.length>1)return failed('权限父实例关联歧义，不能猜测授权');
   const {parent}=permissionRelationEnds(r),parentObject=obj(parent),parentKey=parentObject?.props.find(p=>p.key)?.id;if(!parentKey)return failed('权限父对象唯一编号无效');
   for(const parentRecord of parents){const decision=permissionEffectiveDecision({...ctx,object:parent,key:parentRecord[parentKey],property:'',scopeValue:parentRecord.projectCode},parentRecord,frame,nextVisit);if(decision.error)return decision;if(!decision.allowed)continue;
    const inherited=[...(decision.inherited||[]),{relationId:r.id||'relation:'+relations.indexOf(r),relationName:r.name,parentObject:parent,parentKey:parentRecord[parentKey],childObject:ctx.object,childKey:ctx.key,action:ctx.action}];
    if(ctx.property)return permissionDerivedField(ctx,frame,decision.matched,inherited);
    return {allowed:true,reason:'继承自 '+name(parent)+' '+parentRecord[parentKey]+' 的'+(permissionTypes.find(t=>t.permissionTypeId===ctx.action)?.name||ctx.action)+'权限',matched:decision.matched,steps:[{label:'父向子权限传播',allowed:true,reason:r.name}],inherited};
   }
  }
  return objectDecision;
 }catch{return failed('权限关系实例来源异常，未能完成校验');}
}
function permissionRuntimeStamp(){return JSON.stringify({relations,objects:objects.map(o=>({id:o.id,props:o.props})),projects:permissionProjectRecords,fixtures:permissionTouchFixtures,assertions:typeof assertionRuntime==='function'?assertionRuntime():null});}
function permissionSeedInheritance(){
 if(!obj('Project'))objects.push({id:'Project',name:'项目',desc:'以项目编码识别项目实例，可向所属发布单传播指定操作权限。',domain:'COMMON',status:'已发布',version:'v1.0',count:2,props:[prop('项目编码','projectCode','文本','IRDMS 数据库','PROJECT.CODE','P01',{key:true,required:true}),prop('项目名称','projectName','文本','IRDMS 数据库','PROJECT.NAME','项目 P01',{display:true})]});
 if(!permissionProjectRelation())relations.push({id:'permission.project-release',name:'项目包含发布单',from:'Project',to:'ReleaseOrder',card:'一对多（1:N）',method:'字段关联',left:'projectCode',right:'projectCode',relationType:'business',permissionInheritance:{enabled:true,parentSide:'from',actions:['VIEW']}});
 const sys=connector('irdms');if(!sys.configs.database.tables.some(t=>t.name==='PROJECT'))sys.configs.database.tables.push({name:'PROJECT',description:'项目实例（模拟）'});
 if(!ability('irdms.queryProjects'))capabilities.push({id:'irdms.queryProjects',name:'查询项目实例（模拟）',connector:'irdms',object:'Project',connectionType:'database',method:'数据库查询',resource:'PROJECT',tables:['PROJECT'],params:[['projectCode','项目编码','否']],maps:[outputMap('CODE','Project.projectCode'),outputMap('NAME','Project.projectName')],description:'用于对象权限预览的本地项目样例。',revision:1});
 const table='PROJECT_VIEW_PERMISSION';if(!sys.configs.database.tables.some(t=>t.name===table))sys.configs.database.tables.push({name:table,description:'项目查看允许名单；只有用户编号和项目编号（模拟）'});
 if(!ability('irdms.projectPermissions'))capabilities.push({id:'irdms.projectPermissions',name:'项目查看权限接入（两列示例）',connector:'irdms',object:'PermissionList',connectionType:'database',method:'数据库查询',resource:table,tables:[table],params:[],maps:[outputMap('USER_CODE','PermissionList.subjectId'),outputMap('PROJECT_CODE','PermissionList.resourceKey'),...Object.entries({subjectType:'USER',permissionTypeId:'VIEW',resourceObject:'Project',resourceKind:'OBJECT',instanceScope:'INSTANCE',effect:'ALLOW',status:'ACTIVE'}).map(([key,value])=>({source:'',target:'PermissionList.'+key,valueMode:'constant',constantValue:value})),{source:'',target:'PermissionList.sourceSystem',valueMode:'system',systemValue:'sourceSystem'},{source:'',target:'PermissionList.sourceRecordId',valueMode:'system',systemValue:'recordKey',keyFields:['USER_CODE','PROJECT_CODE']}],description:'已确认此表仅含当前有效的人员项目查看允许；常量在接入能力中明确配置，不从缺列猜测授权。',revision:1,sync:{mode:'manual',intervalMinutes:30,write:'replace'},cleaning:{enabled:true,dropEmpty:false,duplicates:'reject',invalid:'stop',validate:true}});
 permissionTouchFixtures.releaseOrders[0].PROJECT_CODE='P01';
 const fields=permissionRawFields.irdms;permissionRawSources.irdms=permissionRawSources.irdms.filter(row=>!(row[fields.resourceObject]==='ReleaseOrder'&&row[fields.resourceKey]==='001'&&row[fields.permissionTypeId]==='查看'&&row[fields.effect]==='允许'));
 const grant={sourceRecordId:'project:P01',subjectType:'USER',subjectId:'HZ001',permissionTypeId:'VIEW',resourceObject:'Project',resourceKind:'OBJECT',instanceScope:'INSTANCE',resourceKey:'P01',resourceProperty:'',effect:'ALLOW',status:'ACTIVE',validFrom:'2026-01-01T00:00:00+08:00',validTo:'2027-01-01T00:00:00+08:00',sourceSystem:'irdms'};
 permissionRawSources.irdms.push(Object.fromEntries(Object.entries(fields).map(([key,source])=>[source,key==='permissionTypeId'?'查看':key==='effect'?'允许':key==='status'?'有效':grant[key]])));
}
permissionSeedInheritance();
const permissionInheritanceDemoBefore=permissionDemoRecords;
permissionDemoRecords=function(id){return id==='Project'?permissionProjectRecords:permissionInheritanceDemoBefore(id);};
const permissionInheritanceSampleBefore=capabilityPipelineSample;
capabilityPipelineSample=function(c){if(c.id==='irdms.projectPermissions')return {items:structuredClone(permissionProjectAccessRows)};return c.id==='irdms.queryProjects'?{items:permissionProjectRecords.map(r=>({CODE:r.projectCode,NAME:r.projectName,OWNER_ID:r.owner_id,CREATOR_ID:r.creator_id,PRODUCT_LINE_ID:r.product_line_id}))}:permissionInheritanceSampleBefore(c);};
const permissionInheritanceCallBefore=callCapability;
callCapability=function(id,params={},failure='正常',fixture,sampleResponse){if(id==='irdms.projectPermissions'&&sampleResponse===undefined)sampleResponse={items:structuredClone(permissionProjectAccessRows)};if(id==='irdms.queryProjects'&&sampleResponse===undefined)sampleResponse={items:permissionProjectRecords.filter(r=>!params.projectCode||r.projectCode===params.projectCode).map(r=>({CODE:r.projectCode,NAME:r.projectName,OWNER_ID:r.owner_id,CREATOR_ID:r.creator_id,PRODUCT_LINE_ID:r.product_line_id}))};return permissionInheritanceCallBefore(id,params,failure,fixture,sampleResponse);};
permissionSyncSources('irdms.permissions');permissionSyncSources('irdms.projectPermissions');
function permissionRelationPanel(r){
 const p=permissionRelationPolicy(r),ends=permissionRelationEnds(r);
 return '<section class="relation-permission-section section-gap"><div class="between"><h3>权限传播</h3><label class="check-row"><input type="checkbox" data-relation-permission="enabled" '+(p.enabled?'checked':'')+'>是否传播权限</label></div>'+(p.enabled?'<div class="relation-permission-direction section-gap"><div class="form-field"><label for="permission-relation-parent">权限父对象</label><select id="permission-relation-parent" data-relation-permission="parentSide">'+options([['from',name(r.from)+' · '+r.from],['to',name(r.to)+' · '+r.to]],p.parentSide)+'</select></div><span>父 → 子</span><div class="form-field"><label>权限子对象（自动确定）</label><b>'+esc(name(ends.child))+'</b></div></div><div class="permission-checks section-gap">'+permissionTypes.map(t=>'<label class="check-row"><input type="checkbox" data-relation-permission="action" data-permission-action="'+esc(t.permissionTypeId)+'" '+(p.actions?.includes(t.permissionTypeId)?'checked':'')+'>'+esc(t.name)+'</label>').join('')+'</div><p class="tiny muted section-gap">仅向真实关联的子实例传播所选操作，不反向授权，不升级动作。子实例显式拒绝仍优先。</p>':'<p class="tiny muted section-gap">不传播权限；业务关联不代表授权。</p>')+'</section>';
}

const permissionRelationDrawerBefore=relationDrawer;
relationDrawer=function(){const r=state.drawer.draft,html=permissionRelationDrawerBefore(),panel=isBusinessRelation(r)?permissionRelationPanel(r):inf('旧独立权限关系已停用，不作为业务事实或授权依据；请重新明确业务关系。','amber');return html.replace('添加业务关系','添加对象关系').replace('定义业务关系，并配置怎样找到关联记录。','业务关联与父向子权限在同一关系中维护。').replace('<div class="section-gap between"><h3>关联测试</h3>',panel+'<div class="section-gap between"><h3>关联测试</h3>');};
document.addEventListener('change',e=>{const el=e.target,d=state.drawer;if(d?.type!=='relation'||!el.dataset.relationPermission)return;if(!modelAllowed(d.draft.from,'MANAGE_RELATION')||!isBusinessRelation(d.draft))return;const p=d.draft.permissionInheritance??=permissionRelationPolicy(d.draft),key=el.dataset.relationPermission;if(key==='enabled')p.enabled=!!el.checked;else if(key==='parentSide'&&['from','to'].includes(el.value))p.parentSide=el.value;else if(key==='action'){const id=el.dataset.permissionAction;if(!permissionTypes.some(t=>t.permissionTypeId===id))return;p.actions=p.actions.filter(a=>a!==id);if(el.checked)p.actions.push(id);}else return;invalidateRelationTest(d);drawOverlay();});

for(const action of ['test-relation','save-relation']){const before=actionsMap[action];actionsMap[action]=el=>{if(state.drawer?.type!=='relation'||!requirePolicyAction(action,el))return;const d=state.drawer,issue=permissionRelationIssue(d.draft,d.index);if(issue)return errorDrawer(issue);before(el);if(action==='save-relation'&&!state.drawer){permissionState.authorizationVersion++;permissionState.result=null;permissionState.answer=null;permissionState.touchResult=null;log('权限传播',d.draft.name,'成功','关系定义已保存；权限预览使用当前已保存修订。');}};}
const permissionRelationTableBefore=relationTable;
relationTable=function(list){const active=list.filter(isBusinessRelation);let html=permissionRelationTableBefore(active).replace('<th>业务关系</th>','<th>对象关系</th>');for(const r of active){const p=permissionRelationPolicy(r),ends=permissionRelationEnds(r),summary=p.enabled?'权限：'+name(ends.parent)+' → '+name(ends.child)+' · '+p.actions.map(id=>permissionTypes.find(t=>t.permissionTypeId===id)?.name||id).join('／'):'不传播权限';html=html.replace('<td class="field-name">'+esc(r.name)+'</td>','<td class="field-name">'+esc(r.name)+'<small class="permission-relation-summary">'+esc(summary)+'</small></td>');}return html;};
const permissionRelationsScopeBefore=globalRelationScope;
globalRelationScope=function(){const scope=permissionRelationsScopeBefore();return {...scope,edges:scope.edges.filter(isBusinessRelation)};};
const permissionRelationsPageBefore=pages.relations;
pages.relations=function(){delete state.relationTypeFilter;return permissionRelationsPageBefore().replace('统一查看和维护对象之间的业务关系，也可以切换到全量图谱。','统一维护业务关系；权限传播在业务关系内部配置。').replace('展示当前业务分类内全部对象与真实配置关系；箭头表示关系方向','业务图谱展示真实业务关系；父向子权限传播在关系中维护');};

relationAttributeIssue=function(r){return permissionRelationAttributeBefore(r)||permissionRelationIssue(r,relations.indexOf(r));};
const permissionPreviewSnapshots=new WeakMap();
function permissionPreviewStamp(){return JSON.stringify([permissionRuntimeStamp(),permissionState.userId,domainPolicy.saved,permissionState.preview,permissionState.rows,permissionTypes,permissionState.rule,[...permissionState.sources]]);}
const permissionInheritanceEvaluateBefore=permissionEvaluate;
permissionEvaluate=function(input){const before=permissionPreviewStamp();let r=permissionInheritanceEvaluateBefore(input);if(before!==permissionPreviewStamp())r={allowed:false,reason:'权限配置在校验期间变化，请重新校验',matched:[],steps:[]};if(!permissionCanEdit())r={allowed:r.allowed,reason:r.allowed?'当前对象实例允许访问':r.error?'权限校验未能完成':'无权访问该数据',matched:[],steps:[],objectId:r.objectId};permissionPreviewSnapshots.set(r,permissionPreviewStamp());return r;};
const permissionInheritanceResultBefore=permissionResultView;
permissionResultView=function(){const r=permissionState.result;if(r&&permissionPreviewSnapshots.has(r)&&permissionPreviewSnapshots.get(r)!==permissionPreviewStamp()){permissionState.result=null;return inf('权限、对象或关系已变化，旧校验结果已撤销，请重新校验。','amber');}return permissionInheritanceResultBefore();};
const permissionConfigErrorsBefore=configErrors;
configErrors=function(){return [...permissionConfigErrorsBefore(),...relations.map((r,i)=>{const issue=permissionRelationIssue(r,i);return issue?'权限传播设置“'+r.name+'”：'+issue:'';}).filter(Boolean)];};
const permissionTouchFingerprintBefore=permissionTouchFingerprint;
permissionTouchFingerprint=function(){return permissionTouchFingerprintBefore()+permissionRuntimeStamp();};
const permissionInheritanceTouchViewBefore=permissionTouchView;
permissionTouchView=function(){return permissionInheritanceTouchViewBefore().replace('使用页面顶部当前模拟登录人及校验时刻；查询动作为 VIEW。平台编辑权限不替代任一业务来源授权。','默认 HZ001 只有项目 P01 的查看授权，发布单 001 通过关系继承；测试单与软件包继续独立校验。使用页面顶部身份与时刻，操作为 VIEW。')+'<section class="panel permission-inheritance-note"><div class="panel-body"><h3>项目 P01 → 发布单 001</h3><p class="tiny muted section-gap">父向子传播配置在“项目包含发布单”的对象关系中；没有独立传播规则。关系编辑草稿不会生效，保存后本地权限预览采用该修订。</p>'+btn('查看关系内传播设置','permission-open-parent-relation','sm','link')+'</div></section>';};
actionsMap['permission-open-parent-relation']=()=>{const r=permissionProjectRelation();if(!r)return toast('示例关系已删除，请到对象关系中维护');actionsMap['edit-relation']({dataset:{index:String(relations.indexOf(r))}});};

/* 列表只读对象级权限配置摘要，不执行用户或实例授权判断。 */
const permissionObjectConfigurationCache={stamp:'',value:null};
function permissionObjectConfiguration(){
 const internal=new Set(['PermissionList','PermissionType','OntologyObject']),definitions=objects.filter(o=>!internal.has(o.id)),ids=new Set(definitions.map(o=>o.id));
 const configured=typeof assertionRuntime==='function'?assertionRuntime().rules.map(r=>r.objectType):[];
 const directIds=[...new Set([...permissionState.rows.map(r=>r.resourceObject),...configured].filter(id=>ids.has(id)))].sort();
 const sources=capabilities.filter(c=>c.object==='PermissionList').map(c=>{const state=permissionState.sources.get(c.id);return {id:c.id,enabled:!!connector(c.connector)?.enabled,ok:!!state?.ok,objectIds:state?.objectIds||[],stored:state?.signature||'',current:permissionSourceSignature(c)};});
 const relations=businessRelations(),stamp=JSON.stringify({definitions:definitions.map(o=>[o.id,o.props.map(p=>p.id)]),directIds,sources,relations,actions:permissionTypes.map(t=>t.permissionTypeId)});
 if(permissionObjectConfigurationCache.value&&permissionObjectConfigurationCache.stamp===stamp)return permissionObjectConfigurationCache.value;
 const summary=new Map(definitions.map(o=>[o.id,{objectId:o.id,direct:false,inherited:false,configured:false,pending:false}]));
 for(const id of directIds)summary.get(id).direct=true;
 for(const source of sources)if(!source.ok||!source.enabled||source.stored!==source.current)for(const id of source.objectIds)if(summary.has(id))summary.get(id).direct=true;
 for(const relation of relations){const policy=permissionRelationPolicy(relation);if(!policy.enabled)continue;const entry=summary.get(permissionRelationEnds(relation).child);if(!entry)continue;entry.inherited=true;entry.pending=!!permissionRelationIssue(relation,relations.indexOf(relation));}
 const unready=!!permissionSourceReady();for(const entry of summary.values()){entry.configured=entry.direct||entry.inherited;entry.pending=entry.configured&&(entry.pending||unready);Object.freeze(entry);}
 permissionObjectConfigurationCache.stamp=stamp;permissionObjectConfigurationCache.value=summary;return summary;
}
function permissionObjectBadge(id,summary=permissionObjectConfiguration()){
 const entry=summary.get(id);if(!entry?.configured)return '';
 const kind=entry.direct&&entry.inherited?'直接权限配置及父级传播':entry.direct?'直接权限配置':'父级权限传播';
 const label='已配置权限控制'+(entry.pending?'（待同步／检查）':'')+'：'+kind+'。不代表当前用户已获访问权限。';
 return '<span class="object-permission-badge '+(entry.pending?'is-pending':'')+'" data-permission-object="'+esc(id)+'" role="img" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon('shield')+'</span>';
}
const permissionObjectItemsBefore=objectItems;
objectItems=function(){const summary=permissionObjectConfiguration();return permissionObjectItemsBefore().replace(/(<button class="object-item[^"]*"[^>]*data-id="([^"]+)"[^>]*>[\s\S]*?<b>)([\s\S]*?)(<\/b>)/g,(match,start,id,label,end)=>start+'<span class="object-item-label">'+label+'</span>'+permissionObjectBadge(id,summary)+end);};
const permissionObjectPageBefore=pages.objects;
pages.objects=function(){return permissionObjectPageBefore().replace('<div class="directory-note">选择对象，统一管理<br>属性定义 · 对象关系 · 图谱</div>','<div class="directory-note">选择对象，统一管理<br>属性定义 · 对象关系 · 图谱<br><span class="object-permission-legend">'+icon('shield')+' 已配置对象数据权限<br>未标记不代表公开，查询仍默认拒绝</span></div>');};

render();
