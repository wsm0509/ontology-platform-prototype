/* 权限本体、来源映射及统一行权限断言。仅执行本地权限查询演示，不连接真实系统。 */
'use strict';
const permissionActors=[
 {id:'HZ001',name:'张三',department:'D01',manager:'HZ002'},
 {id:'HZ002',name:'李四',department:'D02',manager:'HZ004'},
 {id:'HZ003',name:'王五',department:'D03',manager:'HZ002'},
 {id:'HZ004',name:'赵六',department:'D04'},
 {id:'HZ005',name:'陈思远',department:'D01'},
 {id:'HZ006',name:'林晓',department:'D02'},
 {id:'HZ007',name:'周宁',department:'D03'},
 {id:'HZ008',name:'许嘉怡',department:'D04'}
];
const permissionTypes=[{permissionTypeId:'VIEW',name:'查看',description:'读取有权访问的对象实例及其数据',enabled:true},{permissionTypeId:'EDIT',name:'编辑',description:'业务数据编辑，独立于本体模型编辑权限',enabled:true},{permissionTypeId:'SUBMIT',name:'提交',description:'执行流程提交动作',enabled:true}];
const permissionBindings={userId:'subjectId',action:'permissionTypeId',object:'resourceObject',key:'resourceKey',property:'resourceProperty'};
const permissionState={userId:'HZ001',authorizationVersion:0,section:'platform',tab:'assertions',rows:[],sources:new Map(),result:null,answer:null,preview:{ontologyId:'workspace',action:'VIEW',object:'Material',key:'MAT-20260081',property:'',now:'2026-12-08T10:00:00+08:00'},rule:{id:'PERMISSION-001',name:'统一行权限断言',failureMessage:'无权访问该数据',bindings:{...permissionBindings},revision:1}};
function permissionObjectRecords(){const records=objects.map(o=>({objectId:o.id,objectName:o.name}));const directory=obj('OntologyObject');if(directory)directory.count=records.length;return records;}
function permissionResolveObject(value){if(typeof value!=='string'||!value.trim())return null;const rows=permissionObjectRecords(),ids=rows.filter(r=>r.objectId===value);if(ids.length)return ids.length===1?ids[0]:null;const names=rows.filter(r=>r.objectName===value);return names.length===1?names[0]:null;}
function permissionObjectBasis(c,action){const target=c&&permissionResolveObject(c.object),o=target&&obj(target.objectId),key=o?.props.filter(p=>p.key);if(!target||key.length!==1||!Array.isArray(c.maps)||!c.maps.some(m=>m.target===target.objectId+'.'+key[0].id)||c.maps.some(m=>!o.props.some(p=>m.target===target.objectId+'.'+p.id))||['PermissionList','PermissionType','OntologyObject'].includes(target.objectId)||!permissionTypes.some(t=>t.enabled&&t.permissionTypeId===action))return null;return {...target,keyProperty:key[0].id,scopeProperty:o.props.some(p=>p.id==='projectCode')?'projectCode':'',propertyMode:'inherit'};}
function permissionObjectDirectoryView(){return '<section class="panel"><div class="panel-head"><div><h3>本体对象目录实例</h3><p class="tiny muted section-gap">对象标识是唯一键，与实际本体定义同步；修改业务对象名称不改变授权标识。</p></div></div><div class="table-wrap"><table class="config-table"><thead><tr><th>对象标识（唯一键）</th><th>对象名称</th><th>操作</th></tr></thead><tbody>'+permissionObjectRecords().filter(r=>modelAllowed(r.objectId,'VIEW_MODEL')).map(r=>'<tr><td><code>'+esc(r.objectId)+'</code></td><td>'+esc(r.objectName)+'</td><td>'+btn('查看本体定义','permission-open-object','sm','', 'data-id="'+esc(r.objectId)+'"')+'</td></tr>').join('')+'</tbody></table></div></section>';}

// 第三方权限清单与权限类型属于公共域。是否允许查看管理详情不取决于业务数据权限。
function permissionCanEdit(){return domainCanManage('COMMON');}
function permissionRequireEdit(){if(permissionCanEdit())return true;toast('当前用户无公共域授权管理权限');return false;}
function permissionTime(value,emptyValue){
 if(value===undefined||value===null||value==='')return emptyValue;
 if(typeof value==='number')return Number.isFinite(value)?value:NaN;
 if(typeof value!=='string')return NaN;
 const m=value.match(/^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:T([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:[.][0-9]{1,3})?)?(Z|[+-][0-9]{2}:[0-9]{2}))?$/);
 if(!m)return NaN;const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),calendar=new Date(Date.UTC(y,mo-1,d));
 if(calendar.getUTCFullYear()!==y||calendar.getUTCMonth()!==mo-1||calendar.getUTCDate()!==d||Number(m[4]||0)>23||Number(m[5]||0)>59||Number(m[6]||0)>59)return NaN;
 if(m[7]&&m[7]!=='Z'&&(Number(m[7].slice(1,3))>14||Number(m[7].slice(4))>59||Number(m[7].slice(1,3))===14&&Number(m[7].slice(4))!==0))return NaN;
 return Date.parse(m[4]?value:value+'T00:00:00+08:00');
}
function permissionRecordError(r){
 if(!r||typeof r!=='object')return '授权记录须为对象';
 for(const k of ['sourceRecordId','ontologyId','subjectType','subjectId','permissionTypeId','resourceKind','instanceScope','effect','status'])if(typeof r[k]!=='string'||!r[k].trim())return `授权记录缺少 ${k}`;
 if(!['USER','DEPARTMENT','GROUP'].includes(r.subjectType)||!['OBJECT','PROPERTY'].includes(r.resourceKind)||!['ALL','INSTANCE','PROJECT'].includes(r.instanceScope)||!['ALLOW','DENY'].includes(r.effect)||!['ACTIVE','DISABLED','REVOKED'].includes(r.status))return '授权枚举值无效';
 if(typeof r.resourceObject!=='string'||!permissionObjectRecords().some(o=>o.objectId===r.resourceObject))return '授权对象标识缺失或未登记，不能使用对象名称替代标识';
 if(r.instanceScope!=='ALL'&&(typeof r.resourceKey!=='string'||!r.resourceKey.trim()))return '指定范围缺少实例或项目标识';
 if(r.instanceScope==='ALL'&&r.resourceKey)return '全部实例范围不能同时指定实例';
 if(r.resourceKind==='PROPERTY'&&(typeof r.resourceProperty!=='string'||!r.resourceProperty.trim()))return '属性授权缺少属性标识';
 const from=permissionTime(r.validFrom,-Infinity),to=permissionTime(r.validTo,Infinity);if(Number.isNaN(from)||Number.isNaN(to)||from>=to)return '授权有效期无效';
 return '';
}
function permissionPrepareRows(rows,rule=permissionState.rule){
 const binds={...permissionBindings,...rule?.bindings};return rows.map(r=>r&&typeof r==='object'?{...r,subjectId:r[binds.userId],permissionTypeId:r[binds.action],resourceObject:r[binds.object],resourceKey:r[binds.key],resourceProperty:r[binds.property]}:{});
}
function permissionDecision(rows,context,rule=permissionState.rule){return permissionMatchPrepared(Array.isArray(rows)?permissionPrepareRows(rows,rule):rows,context);}
function permissionMatchPrepared(rows,context){
 const denied=reason=>({allowed:false,reason,matched:[],steps:[]});
 if(!Array.isArray(rows)||!context)return denied('权限数据或上下文无效');
 for(const k of ['ontologyId','userId','action','object','key'])if(typeof context[k]!=='string'||!context[k].trim())return denied('校验上下文不完整，默认拒绝');
 const at=permissionTime(context.now,NaN);if(!Number.isFinite(at))return denied('校验时刻无效，默认拒绝');
 const normalized=rows;
 const principals=[`USER:${context.userId}`,...(context.principals||[])];
 const applicable=normalized.filter(r=>{
  if(r.ontologyId!==context.ontologyId||!principals.includes(`${r.subjectType}:${r.subjectId}`)||r.permissionTypeId!==context.action)return false;
  if(r.resourceObject!==context.object)return false;
  if(r.instanceScope==='ALL')return !r.resourceKey;
  if(r.instanceScope==='PROJECT')return !!context.scopeValue&&r.resourceKey===context.scopeValue;
  return r.instanceScope==='INSTANCE'&&r.resourceKey===context.key;
 });
 if(applicable.some(r=>permissionRecordError(r)))return denied('匹配授权记录无效，默认拒绝');
 const valid=applicable.filter(r=>!permissionRecordError(r)&&r.status==='ACTIVE'&&at>=permissionTime(r.validFrom,-Infinity)&&at<permissionTime(r.validTo,Infinity));
 const decide=(matches,inherited=false)=>{const deny=matches.filter(r=>r.effect==='DENY'),allow=matches.filter(r=>r.effect==='ALLOW');return {allowed:!deny.length&&(!!allow.length||inherited),reason:deny.length?'命中有效拒绝，拒绝优先':allow.length?'命中有效允许授权':inherited?'随本次查询数据投影开放':'未命中有效授权，默认拒绝',matched:matches};};
 const row=decide(valid.filter(r=>r.resourceKind==='OBJECT'));
 const steps=[{label:'对象实例访问',...row}];if(!row.allowed)return {...row,steps};
 if(!context.property)return {...row,steps};
 if(context.propertyMode==='inherit'&&(!Array.isArray(context.exposedProperties)||!context.exposedProperties.includes(context.property)))return {allowed:false,reason:'该属性不在本次查询的数据投影中',matched:row.matched,steps};
 const fieldResult=decide(valid.filter(r=>r.resourceKind==='PROPERTY'&&r.resourceProperty===context.property),context.propertyMode==='inherit');
 steps.push({label:'属性访问',...fieldResult});return {...fieldResult,matched:[...row.matched,...fieldResult.matched],steps};
}
function permissionFilterRecords(grants,context,records,keyProp){
 const result=[];for(const record of records){const key=record[keyProp];if(typeof key!=='string'||!key)continue;const ctx={...context,key,property:'',scopeValue:context.scopeProperty?record[context.scopeProperty]:context.scopeValue};if(!permissionDecision(grants,ctx).allowed)continue;const properties={};for(const [property,value]of Object.entries(record)){if(context.exposedProperties&&!context.exposedProperties.includes(property))continue;if(permissionDecision(grants,{...ctx,property}).allowed)properties[property]=value;}result.push({identity:`${context.object}:${key}`,properties});}return result;
}


function permissionSourceSignature(c){if(!c)return '';return JSON.stringify({id:c.id,connector:c.connector,object:c.object,method:c.method,resource:c.resource,connectionType:c.connectionType,tables:c.tables,params:c.params,maps:c.maps,cleaning:c.cleaning,sync:c.sync});}
function permissionImportSource(id,result){
 const c=ability(id);if(!c||c.object!=='PermissionList')return {ok:false,error:'权限来源查询不存在'};
 let error=result?.ok?'':result?.error||'权限数据未就绪';const records=[];
 if(!error&&!Array.isArray(result.normalized))error='权限来源必须返回实例列表';
 const seen=new Set();if(!error)for(const item of result.normalized){
  if(!item||typeof item!=='object'||!item.properties||typeof item.properties!=='object'){error='权限来源实例结构无效';break;}
  const value=structuredClone(item.properties),original=value.sourceRecordId;
  delete value.listId;value.sourceRecordId=`${id}:${original}`;value.sourceSystem=c.connector;
  if(!Object.hasOwn(value,'ontologyId'))value.ontologyId='workspace';
  if(typeof original!=='string'||!original.trim())error='权限来源缺少稳定记录编号';
  else if(value.ontologyId!=='workspace')error='权限来源空间与当前运行上下文不一致';
  else if(seen.has(value.sourceRecordId))error='同一权限来源存在重复记录编号';
  else error=permissionRecordError(value);
  if(!error&&!permissionTypes.some(t=>t.enabled&&t.permissionTypeId===value.permissionTypeId))error='权限类型未登记或已停用';
  if(error)break;seen.add(value.sourceRecordId);records.push(value);
 }
 const previousObjectIds=permissionState.sources.get(id)?.objectIds||[...new Set(permissionState.rows.filter(r=>r.sourceCapability===id).map(r=>r.resourceObject))];
 permissionState.rows=permissionState.rows.filter(r=>r.sourceCapability!==id);
 if(!error)permissionState.rows.push(...records.map(r=>({...r,sourceCapability:id})));
 permissionState.sources.set(id,{ok:!error,error,signature:permissionSourceSignature(c),at:now(),count:error?0:records.length,objectIds:error?[...previousObjectIds]:[...new Set(records.map(r=>r.resourceObject))]});
 permissionState.authorizationVersion++;permissionState.result=null;permissionState.answer=null;const o=obj('PermissionList');if(o)o.count=permissionState.rows.length;
 return {ok:!error,error,count:error?0:records.length};
}
function permissionSourceReady(sourceSystem){
 const queries=capabilities.filter(c=>c.object==='PermissionList'&&(!sourceSystem||c.connector===sourceSystem));if(!queries.length)return '权限来源未就绪：没有权限数据取数能力';
 if(queries.some(c=>!connector(c.connector)?.enabled))return '权限来源未就绪：权限数据连接已停用';
 for(const c of queries){const s=permissionState.sources.get(c.id);if(!s?.ok||s.signature!==permissionSourceSignature(c))return `权限来源未就绪：${c.name}${s?.error?' · '+s.error:' · 请重新同步'}`;}return '';
}
function permissionSyncSources(id){
 const queries=capabilities.filter(c=>c.object==='PermissionList'&&(!id||c.id===id));return queries.map(c=>{const r=callCapability(c.id,{});const imported=permissionImportSource(c.id,r);return {id:c.id,...imported};});
}
function permissionQueryContext(c,basis,record,action,at){
 const p=record.properties||record,actor=permissionActors.find(a=>a.id===permissionState.userId);
 return {ontologyId:'workspace',userId:permissionState.userId,principals:actor?['DEPARTMENT:'+actor.department]:[],action,object:basis.objectId,key:p[basis.keyProperty],property:'',now:at,scopeValue:basis.scopeProperty?p[basis.scopeProperty]:undefined,propertyMode:'inherit',exposedProperties:c.maps.map(x=>x.target.split('.')[1]).filter(Boolean)};
}
function permissionBuildPlan(rows,c,basis,action,at,preparedRows=permissionPrepareRows(rows)){
 const actor=permissionActors.find(a=>a.id===permissionState.userId),subjects=['USER:'+permissionState.userId,...(actor?['DEPARTMENT:'+actor.department]:[])],time=permissionTime(at,NaN);
 const prepared=preparedRows.filter(r=>r.ontologyId==='workspace'&&subjects.includes(r.subjectType+':'+r.subjectId)&&r.permissionTypeId===action&&r.resourceObject===basis.objectId);
 const active=prepared.filter(r=>!permissionRecordError(r)&&r.status==='ACTIVE'&&time>=permissionTime(r.validFrom,-Infinity)&&time<permissionTime(r.validTo,Infinity));
 const ranges=effect=>active.filter(r=>r.resourceKind==='OBJECT'&&r.effect===effect).map(r=>({scope:r.instanceScope,key:r.resourceKey}));
 return {prepared,allowRanges:ranges('ALLOW'),denyRanges:ranges('DENY'),objectId:basis.objectId};
}
function permissionQuery(id,params={},action='VIEW'){
 const c=ability(id),basis=permissionObjectBasis(c,action);if(!basis)return {ok:false,error:'授权对象标识、实例主键或权限动作无效，默认拒绝',records:[]};
 const unready=permissionSourceReady();if(unready)return {ok:false,error:unready,records:[]};
 const at=permissionState.preview.now;if(!Number.isFinite(permissionTime(at,NaN)))return {ok:false,error:'校验时刻无效，无法查询',records:[]};
 const grants=structuredClone(permissionState.rows),version=permissionState.authorizationVersion,actorId=permissionState.userId,signature=JSON.stringify({basis,query:permissionSourceSignature(c),rule:permissionState.rule,grants,types:permissionTypes,runtime:typeof permissionRuntimeStamp==='function'?permissionRuntimeStamp():''});
 const frame=typeof permissionEvaluationFrame==='function'?permissionEvaluationFrame(grants):null,plan=permissionBuildPlan(grants,c,basis,action,at,frame?.grants);const canInherit=typeof permissionParentRelations==='function'&&permissionParentRelations(basis.objectId,action).length;const canAssert=typeof applicableAssertions==='function'&&applicableAssertions(basis.objectId,action).length;if(!plan.allowRanges.length&&!canInherit&&!canAssert||plan.denyRanges.some(r=>r.scope==='ALL'))return {ok:true,records:[],capability:id,objectId:basis.objectId,scope:'当前用户有权查看的范围'};
 const result=callCapability(id,params);if(!result.ok)return {...result,records:[]};if(!Array.isArray(result.normalized))return {ok:false,error:'本次查询没有返回本体实例列表',records:[]};
 if(permissionSourceReady()||version!==permissionState.authorizationVersion||actorId!==permissionState.userId||at!==permissionState.preview.now||signature!==JSON.stringify({basis:permissionObjectBasis(ability(id),action),query:permissionSourceSignature(ability(id)),rule:permissionState.rule,grants:permissionState.rows,types:permissionTypes,runtime:typeof permissionRuntimeStamp==='function'?permissionRuntimeStamp():''}))return {ok:false,error:'权限配置或查询对象在查询期间变化，请重新查询',records:[]};
 const records=[],decisions=[];for(const row of result.normalized){const ctx=permissionQueryContext(c,basis,row,action,at),decision=frame?permissionEffectiveDecision(ctx,row.properties,frame):permissionMatchPrepared(plan.prepared,ctx);if(decision.error)return {ok:false,error:decision.error,records:[]};if(permissionCanEdit())decisions.push({identity:row.identity,key:ctx.key,allowed:decision.allowed,reason:decision.reason,matched:decision.matched.map(r=>r.sourceRecordId),...(decision.inherited?{inherited:decision.inherited}:{})});if(!decision.allowed)continue;const properties={};for(const property of ctx.exposedProperties){const field=frame?permissionEffectiveDecision({...ctx,property},row.properties,frame):permissionMatchPrepared(plan.prepared,{...ctx,property});if(field.error)return {ok:false,error:field.error,records:[]};if(field.allowed)properties[property]=row.properties[property];}records.push({identity:row.identity,properties});}
 if(permissionSourceReady()||version!==permissionState.authorizationVersion||actorId!==permissionState.userId||at!==permissionState.preview.now||signature!==JSON.stringify({basis:permissionObjectBasis(ability(id),action),query:permissionSourceSignature(ability(id)),rule:permissionState.rule,grants:permissionState.rows,types:permissionTypes,runtime:typeof permissionRuntimeStamp==='function'?permissionRuntimeStamp():''}))return {ok:false,error:'权限配置在授权期间变化，请重新查询',records:[]};
 return {ok:true,records,capability:id,objectId:basis.objectId,scope:'当前用户有权查看的范围',ruleVersion:permissionState.rule.revision,...(permissionCanEdit()?{decisions,plan:{objectId:plan.objectId,allowRanges:plan.allowRanges,denyRanges:plan.denyRanges}}:{})};
}
function permissionCapabilityForObject(id){return capabilities.find(c=>c.object===id&&c.id==='irdms.queryReleaseOrders')||capabilities.find(c=>c.object===id&&permissionObjectBasis(c,'VIEW'));}
function permissionEvaluate(input){
 const target=permissionResolveObject(input.object),context={...input,userId:permissionState.userId,object:target?.objectId};
 const c=context.capability?ability(context.capability):permissionCapabilityForObject(context.object),basis=permissionObjectBasis(c,context.action);
 if(!basis||basis.objectId!==context.object)return {allowed:false,reason:'授权对象标识、实例主键或权限动作无效，默认拒绝',matched:[],steps:[]};
 const unready=permissionSourceReady();if(unready)return {allowed:false,reason:unready,matched:[],steps:[]};
 const raw=permissionDemoRecords(context.object).find(r=>r[basis.keyProperty]===context.key);if(!raw)return {allowed:false,reason:'当前实例不可访问',matched:[],steps:[]};
 const built=permissionQueryContext(c,basis,raw,context.action,context.now);
 return {...(typeof permissionEffectiveDecision==='function'?permissionEffectiveDecision({...built,property:context.property||''},raw):permissionDecision(permissionState.rows,{...built,property:context.property||''})),context:{...built,property:context.property||''},objectId:basis.objectId};
}

function permissionAnswerMaterialRelease(materialCode){
 const material=permissionQuery('pis.getMaterial',{materialCode});if(!material.ok)return {ok:false,answer:'无法查询物料：'+material.error};if(!material.records.length)return {ok:false,answer:'当前物料不可访问，无法继续查询发布情况'};
 const releases=permissionQuery('irdms.queryReleaseOrders',{materialCode});if(!releases.ok)return {ok:false,answer:'无法查询发布单：'+releases.error};
 const published=releases.records.filter(r=>r.properties.status==='已发布');
 return {ok:true,answer:published.length?`在你有权查看的发布单范围内，物料 ${materialCode} 已发布，发布单：${published.map(r=>r.properties.releaseOrderId).join('、')}。`:`在你有权查看的发布单范围内，未找到物料 ${materialCode} 已发布的记录。`,records:releases.records};
}
const permissionReleaseRecords=[
 {releaseOrderId:'REL-2026-0108',releaseSubject:'欧洲版主程序升级',projectCode:'PRJ-2026-A',status:'已发布',materialCodes:['MAT-20260081']},
 {releaseOrderId:'REL-2026-0110',releaseSubject:'项目 B 新品发布',projectCode:'PRJ-2026-B',status:'已发布',materialCodes:['MAT-20260082']},
 {releaseOrderId:'REL-2026-0111',releaseSubject:'项目 A 待发布物料',projectCode:'PRJ-2026-A',status:'草稿',materialCodes:['MAT-20260082']}
];
function permissionDemoRecords(id){if(id==='ReleaseOrder')return permissionReleaseRecords.map(r=>({...r}));if(id==='Material')return catalog.map(r=>({materialCode:r.materialCode,materialName:r.materialName,modelCode:r.modelCode,inCatalog:!!r.inCatalog}));const o=obj(id);return o?[Object.fromEntries(o.props.map(p=>[p.id,p.value]))]:[];}
function permissionSeedModels(){
 if(!obj('OntologyObject'))objects.push({id:'OntologyObject',name:'本体对象',desc:'登记本体定义的对象标识与名称；权限清单通过对象标识引用授权对象。',domain:'COMMON',version:'v1.0',status:'已发布',count:0,props:[prop('对象标识','objectId','文本','本体定义','objectId','ReleaseOrder',{key:true,required:true,definition:'与实际业务本体定义的英文标识一致，唯一键'}),prop('对象名称','objectName','文本','本体定义','objectName','发布单',{display:true,required:true,definition:'对象显示名称，不参与权限主键匹配'})]});
 const attributes=[
 ['主体类型','subjectType','枚举','USER',{required:true},'说明授权给哪类身份：USER 人员、DEPARTMENT 部门、GROUP 用户组。与授权主体编号一起识别谁被授权；人员权限表可在接入能力中统一固定为 USER。'],
 ['授权主体','subjectId','引用','HZ001',{required:true,ref:'Person'},'说明这条权限控制谁，填写人员、部门或用户组的稳定编号。例如 HZ001 表示人员 HZ001；人员编号对齐 Person.personCode，不能仅靠“张三”这样的姓名匹配。'],
 ['权限类型','permissionTypeId','引用','VIEW',{required:true,ref:'PermissionType'},'说明允许或禁止什么操作：VIEW 查看、EDIT 编辑、SUBMIT 提交，引用权限类型的稳定标识。专门的查看权限表可统一固定 VIEW；查看权限不自动获得编辑或提交权限。'],
 ['授权对象标识','resourceObject','引用','ReleaseOrder',{required:true,ref:'OntologyObject'},'说明权限针对哪个对象类型，引用本体对象.objectId。例如 ReleaseOrder 代表发布单对象，Project 代表项目对象；这里不是发布单 001 或项目 P01 的实例编号。'],
 ['授权内容','resourceKind','枚举','OBJECT',{required:true},'说明控制什么：OBJECT 控制整个对象实例；PROPERTY 控制其中某个属性。普通行权限表可统一固定 OBJECT；属性权限需同时指定属性标识和允许／拒绝，不是 PROPERTY 对象的实例。'],
 ['访问范围','instanceScope','枚举','INSTANCE',{required:true},'说明这条权限对哪些实例生效：INSTANCE 仅指定实例，如发布单 001；ALL 为该对象全部实例，不是所有对象。PROJECT 仅兼容来源明确的项目范围；项目向发布单传播在业务关系中维护。'],
 ['实例／范围标识','resourceKey','文本','001',{},'说明具体哪条数据：INSTANCE 时填目标对象的唯一编号，如发布单 001 或项目 P01，必需且精确匹配；PROJECT 时填项目范围编号；ALL 时留空，不能以缺少编号代表全部实例。'],
 ['属性限制','resourceProperty','文本','',{},'PROPERTY 时说明具体哪个属性，填目标对象内的属性标识，如 purchaseAmount 代表采购金额，不是属性值“10 万元”。属性授权时必填；普通 OBJECT 授权可留空，属性默认随本次有权查询的投影返回。'],
 ['授权效果','effect','枚举','ALLOW',{required:true},'说明允许还是禁止：ALLOW 允许，DENY 拒绝。PROPERTY + purchaseAmount + DENY 表示禁止查看采购金额；拒绝优先，无有效允许仍拒绝。只有确认源表为允许名单时才能统一固定 ALLOW。'],
 ['状态','status','枚举','ACTIVE',{required:true},'说明这条授权当前是否仍有效：ACTIVE 有效、DISABLED 停用、REVOKED 已撤销。只有有效且处于生效时间内的记录参与判定；仅返回当前有效授权的快照可明确固定 ACTIVE。'],
 ['生效时间','validFrom','文本','2026-01-01T00:00:00+08:00',{},'说明这条授权从什么时候开始生效，例如 2026-01-01T00:00:00+08:00；早于此时不生效。来源没有开始时间限制时可留空，不需要人为补一个日期，不能代替有效状态判断。'],
 ['失效时间','validTo','文本','2027-01-01T00:00:00+08:00',{},'说明这条授权到什么时候失效，达到此时即不再参与授权；有效区间为左闭右开。来源没有结束时间限制时可留空，撤权仍通过状态变更或来源完整刷新移除记录实现。'],
 ['来源系统','sourceSystem','文本','irdms',{required:true},'说明授权来自哪个系统，例如 irdms 或 pis。由取数能力当前绑定的系统连接自动补充，不要求原权限表有这一列；用于追溯和撤权，不代表该系统所有对象都获授权。'],
 ['来源记录编号','sourceRecordId','文本','irdms.permissions:001',{key:true,display:true,required:true},'用于唯一识别一条来源授权，优先映射源表主键；无主键时配置用户编号＋项目编号等稳定组合键。接入后自动加来源能力前缀，避免跨来源同号覆盖；不能用固定值、行号或随机数生成。']
 ];
 if(!obj('PermissionList'))objects.push({id:'PermissionList',name:'权限清单',desc:'汇集本系统和第三方的对象实例授权；按当前登录人、操作、对象标识和实例主键执行泛化行权限断言。',domain:'COMMON',version:'v1.0',status:'已发布',count:0,props:attributes.map(([n,id,type,value,more,definition])=>prop(n,id,type,'权限数据接入','PermissionList.'+id,value,{...more,definition}))});
 if(!obj('PermissionType'))objects.push({id:'PermissionType',name:'权限类型',desc:'统一查看、编辑、提交等业务动作标识，源系统动作通过枚举映射归一化。',domain:'COMMON',version:'v1.0',status:'已发布',count:permissionTypes.length,props:[prop('权限类型编号','permissionTypeId','文本','系统内置','PermissionType.permissionTypeId','VIEW',{key:true,required:true,definition:'动作稳定标识'}),prop('权限名称','name','文本','系统内置','PermissionType.name','查看',{display:true,required:true,definition:'页面显示名称'}),prop('说明','description','文本','系统内置','PermissionType.description','读取有权访问的对象实例及其数据',{definition:'业务动作含义'}),prop('启用','enabled','布尔','系统内置','PermissionType.enabled',true,{definition:'停用后对应动作不放行'})]});
 for(const r of [{name:'授权对象',from:'PermissionList',to:'OntologyObject',card:'多对一（N:1）',method:'字段关联',left:'resourceObject',right:'objectId'},{name:'授权给人员',from:'PermissionList',to:'Person',card:'多对一（N:1）',method:'字段关联',left:'subjectId',right:'personCode',matchConditions:[{left:'subjectId',right:'personCode',operator:'eq'}],filters:[{side:'from',attribute:'subjectType',operator:'eq',value:'USER'}]},{name:'使用权限类型',from:'PermissionList',to:'PermissionType',card:'多对一（N:1）',method:'字段关联',left:'permissionTypeId',right:'permissionTypeId'}])if(!relations.some(x=>x.from===r.from&&x.to===r.to))relations.push(r);
}
const permissionRawFields={irdms:{subjectType:'SUBJECT_TYPE',subjectId:'USER_CODE',permissionTypeId:'ACTION_NAME',resourceObject:'OBJECT_CODE',resourceKind:'CONTENT_TYPE',instanceScope:'SCOPE_TYPE',resourceKey:'SCOPE_KEY',resourceProperty:'PROPERTY_CODE',effect:'DECISION',status:'STATE',validFrom:'START_AT',validTo:'END_AT',sourceSystem:'SYSTEM_CODE',sourceRecordId:'ROW_ID'},pis:{subjectType:'principal_type',subjectId:'account_id',permissionTypeId:'operation',resourceObject:'object_type',resourceKind:'content_type',instanceScope:'data_scope',resourceKey:'data_key',resourceProperty:'property_id',effect:'grant_effect',status:'grant_status',validFrom:'start_time',validTo:'expire_time',sourceSystem:'system_id',sourceRecordId:'record_id'}};
const permissionRawSources={irdms:[],pis:[]};
function permissionSeedSources(){
 const base={subjectType:'USER',resourceObject:'ReleaseOrder',resourceKind:'OBJECT',instanceScope:'INSTANCE',resourceProperty:'',status:'ACTIVE',validFrom:'2026-01-01T00:00:00+08:00',validTo:'2027-01-01T00:00:00+08:00'};
 const seeds={irdms:[{...base,sourceRecordId:'001',subjectId:'HZ001',permissionTypeId:'VIEW',resourceKey:'PRJ-2026-A',effect:'ALLOW'},{...base,sourceRecordId:'002',subjectId:'HZ001',permissionTypeId:'EDIT',resourceKey:'PRJ-2026-A',effect:'DENY'},{...base,sourceRecordId:'003',subjectId:'HZ002',permissionTypeId:'VIEW',resourceKey:'PRJ-2026-B',effect:'ALLOW'},{...base,sourceRecordId:'004',subjectId:'HZ003',permissionTypeId:'VIEW',resourceKey:'PRJ-2026-A',effect:'ALLOW',status:'REVOKED'},{...base,sourceRecordId:'005',subjectId:'HZ001',permissionTypeId:'SUBMIT',resourceKey:'PRJ-2026-A',effect:'ALLOW',validTo:'2026-11-30T00:00:00+08:00'}],pis:[{...base,sourceRecordId:'001',subjectId:'HZ001',permissionTypeId:'VIEW',resourceObject:'Material',instanceScope:'INSTANCE',resourceKey:'MAT-20260081',effect:'ALLOW'},{...base,sourceRecordId:'002',subjectId:'HZ001',permissionTypeId:'VIEW',resourceObject:'Material',instanceScope:'INSTANCE',resourceKey:'MAT-20260082',effect:'DENY'},{...base,sourceRecordId:'003',subjectId:'HZ002',permissionTypeId:'VIEW',resourceObject:'Material',instanceScope:'ALL',resourceKey:'',effect:'ALLOW'}]};
 seeds.irdms=seeds.irdms.flatMap(r=>(r.resourceKey==='PRJ-2026-A'?['001','REL-2026-0108','REL-2026-0111']:['REL-2026-0110']).map(key=>({...r,sourceRecordId:r.sourceRecordId+':'+key,resourceKey:key})));
 for(const system of ['irdms','pis']){
  const fields=permissionRawFields[system];permissionRawSources[system]=seeds[system].map(r=>Object.fromEntries(Object.entries(fields).map(([target,source])=>{let value=target==='sourceSystem'?system:r[target];if(system==='irdms'&&target==='permissionTypeId')value={VIEW:'查看',EDIT:'编辑',SUBMIT:'提交'}[value];if(system==='irdms'&&target==='effect')value=value==='ALLOW'?'允许':'拒绝';if(system==='irdms'&&target==='status')value={ACTIVE:'有效',DISABLED:'停用',REVOKED:'已撤销'}[value];return [source,value];})));
  const table=system==='irdms'?'PERMISSION_ACL':'PIS_ACCESS_GRANT',sys=connector(system);
  if(sys){Object.assign(sys,systemConnectionDraft(sys));if(!sys.types.includes('database')){sys.types.push('database');Object.assign(sys.configs.database,{host:'irdms-db.example.invalid',database:'IRDMS',auth:'secret/demo-irdms-readonly'});}}
  if(sys?.configs?.database&&!sys.configs.database.tables.some(t=>t.name===table))sys.configs.database.tables.push({name:table,description:'对象行权限表（模拟）'});
  const maps=Object.entries(fields).map(([target,source])=>{const m=target==='sourceSystem'?{source:'',target:'PermissionList.sourceSystem',valueMode:'system',systemValue:'sourceSystem'}:outputMap(source,`PermissionList.${target}`);if(system==='irdms'&&['permissionTypeId','effect','status'].includes(target))m.processing={enabled:true,convert:'enum',enumText:target==='permissionTypeId'?`查看=VIEW
编辑=EDIT
提交=SUBMIT`:target==='effect'?`允许=ALLOW
拒绝=DENY`:`有效=ACTIVE
停用=DISABLED
已撤销=REVOKED`};return m;});
  if(!ability(system+'.permissions'))capabilities.push({id:system+'.permissions',name:(system==='irdms'?'IRDMS 对象权限':'PIS 对象权限')+'同步（模拟）',connector:system,object:'PermissionList',method:'数据库查询',connectionType:'database',resource:table,tables:[table],params:[],maps,description:'内部受控读取权限，授权对象标识必须对应本体对象目录；同来源完整刷新以移除撤权。',revision:1,sync:{mode:'manual',intervalMinutes:30,write:'replace'},cleaning:{enabled:true,dropEmpty:false,duplicates:'reject',invalid:'stop',validate:true}});
 }
 const sys=connector('irdms'),table='PRODUCT_RELEASE_ORDER';if(sys?.configs?.database&&!sys.configs.database.tables.some(t=>t.name===table))sys.configs.database.tables.push({name:table,description:'发布主单（模拟）'});
 if(!ability('irdms.queryReleaseOrders'))capabilities.push({id:'irdms.queryReleaseOrders',name:'按物料查询发布单（模拟）',connector:'irdms',object:'ReleaseOrder',method:'数据库查询',connectionType:'database',resource:table,tables:[table],params:[['materialCode','物料编码','否']],maps:[outputMap('ID','ReleaseOrder.releaseOrderId'),outputMap('SUBJECT','ReleaseOrder.releaseSubject'),outputMap('PROJECT_CODE','ReleaseOrder.projectCode'),outputMap('STATUS','ReleaseOrder.status')],description:'本地发布单状态样例；通过权限查询入口按项目范围过滤。',revision:1});
}
permissionSeedModels();permissionSeedSources();
const permissionSampleBefore=capabilityPipelineSample;
capabilityPipelineSample=function(c){if(c.object==='PermissionList'&&Object.hasOwn(permissionRawSources,c.connector))return {items:structuredClone(permissionRawSources[c.connector])};if(c.id==='irdms.queryReleaseOrders')return {items:permissionReleaseRecords.map(r=>({ID:r.releaseOrderId,SUBJECT:r.releaseSubject,PROJECT_CODE:r.projectCode,STATUS:r.status}))};return permissionSampleBefore(c);};
const permissionCallBefore=callCapability;
callCapability=function(id,params={},failure='正常',fixture,sampleResponse){
 const c=ability(id);if(sampleResponse===undefined&&c?.object==='PermissionList'&&Object.hasOwn(permissionRawSources,c.connector))sampleResponse={items:structuredClone(permissionRawSources[c.connector])};
 if(sampleResponse===undefined&&id==='irdms.queryReleaseOrders')sampleResponse={items:permissionReleaseRecords.filter(r=>!params.materialCode||r.materialCodes.includes(params.materialCode)).map(r=>({ID:r.releaseOrderId,SUBJECT:r.releaseSubject,PROJECT_CODE:r.projectCode,STATUS:r.status}))};
 return permissionCallBefore(id,params,failure,fixture,sampleResponse);
};
permissionSyncSources();

function permissionControl(label,key,value,kind='text',choices=[],help=''){
 const id='permission-'+key;return `<div class="form-field"><label for="${id}">${label}</label>${kind==='select'?`<select id="${id}" data-permission-context="${key}">${options(choices,value)}</select>`:`<input id="${id}" data-permission-context="${key}" value="${esc(value??'')}" type="${kind}">`}${help?`<small>${esc(help)}</small>`:''}</div>`;
}
function permissionSourceName(id){return id==='irdms'?'IRDMS':id==='pis'?'PIS':connector(id)?.name||id;}
function permissionStatusLabel(r){if(r.status!=='ACTIVE')return ({DISABLED:'停用',REVOKED:'已撤销'})[r.status]||r.status;const at=permissionTime(permissionState.preview.now,NaN);if(at>=permissionTime(r.validTo,Infinity))return '已过期';if(at<permissionTime(r.validFrom,-Infinity))return '未生效';return '有效';}
function permissionListView(){
 if(typeof authorizedDomains!=='function'?!permissionCanEdit():!authorizedDomains('MANAGE_GRANTS').length)return `<div class="panel-body">${inf('权限清单属于授权管理数据，当前模拟用户只能查看业务查询结果，不能枚举全部授权。')}</div>`;
 const records=permissionState.rows.filter(r=>typeof domainInScope!=='function'||domainCanManage(obj(r.resourceObject)?.domain));
 return `<div class="table-toolbar"><div><h3>权限清单实例</h3><p class="tiny muted section-gap">${records.length} 条授权记录 · 来源完整刷新 · 拒绝优先</p></div>${permissionCanEdit()?btn('同步权限来源','permission-sync-all','sm','refresh'):''}</div><div class="table-wrap"><table class="config-table permission-table"><thead><tr><th>主体 / 来源</th><th>授权对象标识 / 操作</th><th>访问范围</th><th>效果 / 状态</th><th>详情</th></tr></thead><tbody>${records.map(r=>`<tr><td class="field-name">${esc(r.subjectId)}<small>${esc(permissionSourceName(r.sourceSystem))} · ${esc(r.subjectType)}</small></td><td>${esc(r.resourceObject)}<small class="field-path">${esc(permissionTypes.find(t=>t.permissionTypeId===r.permissionTypeId)?.name||r.permissionTypeId)} · ${esc(r.permissionTypeId)}</small></td><td>${r.instanceScope==='ALL'?'该对象全部实例':r.instanceScope==='PROJECT'?'项目范围':'指定实例'}<small class="field-path">${esc(r.resourceKey||'—')}</small></td><td>${pill(r.effect==='DENY'?'拒绝':'允许',r.effect==='DENY'?'red':'green')} ${pill(permissionStatusLabel(r),permissionStatusLabel(r)==='有效'?'':'amber')}</td><td>${btn('记录详情','permission-record','sm','',`data-id="${esc(r.sourceRecordId)}"`)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">没有已接入的权限实例，默认拒绝访问。</td></tr>'}</tbody></table></div>`;
}
function permissionTypeView(){return `<div class="table-toolbar"><h3>权限类型实例</h3>${btn('新增权限类型','permission-add-type','sm','plus',permissionCanEdit()?'':'disabled')}</div><div class="table-wrap"><table class="config-table"><thead><tr><th>权限类型编号</th><th>名称</th><th>说明</th><th>状态</th><th>操作</th></tr></thead><tbody>${permissionTypes.map(t=>`<tr><td><code>${esc(t.permissionTypeId)}</code></td><td>${esc(t.name)}</td><td>${esc(t.description)}</td><td>${pill(t.enabled?'启用':'停用',t.enabled?'green':'amber')}</td><td>${btn('编辑实例','permission-edit-type','sm','',`data-id="${esc(t.permissionTypeId)}" ${permissionCanEdit()?'':'disabled'}`)}</td></tr>`).join('')}</tbody></table></div><div class="panel-body">${inf('这些是业务动作类型。业务域的模型操作权限单独配置，不因业务动作同名而自动获得授权。')}</div>`;}
function permissionSourcesView(){return `<section class="panel"><div class="panel-head between"><div><h3>权限数据接入</h3><p class="tiny muted section-gap">复用数据库／API 取数能力，目标对象统一为权限清单。</p></div>${btn('同步全部来源','permission-sync-all','sm','refresh',permissionCanEdit()?'':'disabled')}</div><div class="table-wrap"><table class="config-table"><thead><tr><th>来源 / 取数能力</th><th>映射目标</th><th>同步状态</th><th>操作</th></tr></thead><tbody>${capabilities.filter(c=>c.object==='PermissionList').map(c=>{const s=permissionState.sources.get(c.id),ready=!permissionSourceReady(c.connector);return `<tr><td class="field-name">${esc(c.name)}<small>${esc(c.resource)} · ${esc(permissionSourceName(c.connector))}</small></td><td>权限清单<small class="field-path">${c.maps.length} 项字段映射 · 动作／效果枚举转换</small></td><td>${pill(ready?'就绪':'未就绪',ready?'green':'red')}<small class="field-path">${s?`${s.count} 条 · ${esc(s.at)}`:'尚未同步'}</small>${!ready?`<small class="danger-text field-path">${esc(s?.error||'来源变化，请重新同步')}</small>`:''}</td><td><div class="row">${btn('配置来源','edit-capability','sm','',`data-id="${esc(c.id)}" ${permissionCanEdit()?'':'disabled'}`)}${btn('同步','permission-sync-source','sm','refresh',`data-id="${esc(c.id)}" ${permissionCanEdit()?'':'disabled'}`)}</div></td></tr>`;}).join('')}</tbody></table></div><div class="panel-body">${inf('同一来源成功后完整替换该来源授权，移除已撤销记录。失败、停用或字段映射变化时，该来源不继续用旧授权放行；其他系统的允许不能替代。','amber')}</div></section>`;}
function permissionRuleView(){const r=permissionState.rule;return `<section class="panel"><div class="panel-head between"><div><h3>${esc(r.name)}</h3><p class="tiny muted section-gap">${esc(r.id)} · 修订 ${r.revision} · 一套泛化规则按对象标识检查实例行权限</p></div>${btn('配置匹配字段与提示','permission-edit-rule','sm','edit',permissionCanEdit()?'':'disabled')}</div><div class="panel-body"><div class="permission-assertion"><span class="tiny muted">始终执行 · 无业务前置条件</span><strong>当前登录人 + 操作 + 对象标识 + 实例：有效授权为允许</strong></div><div class="permission-policy-label section-gap">${icon('shield')}<span>授权判定策略 · 系统固定</span></div><div class="permission-decision-flow"><div><b>存在有效拒绝</b><span class="danger-text">拒绝优先</span></div><div><b>清单或其他断言允许</b><span>允许访问</span></div><div><b>无有效授权／校验异常</b><span class="danger-text">默认拒绝</span></div></div><div class="table-wrap section-gap"><table><thead><tr><th>运行时参数</th><th>可信取值来源</th><th>清单匹配属性</th></tr></thead><tbody>${[['当前登录人','服务端身份；原型使用模拟登录人','userId'],['当前动作','本次操作的权限类型标识','action'],['当前查询对象','本体对象目录 objectId，匹配清单 resourceObject','object'],['当前实例主键','实际返回行的对象唯一编号','key']].map(([label,source,key])=>`<tr><td>${label}</td><td>${source}</td><td><code>PermissionList.${esc(r.bindings[key])}</code></td></tr>`).join('')}</tbody></table></div><p class="tiny muted section-gap">本体对象.objectId → 权限清单.resourceObject；实例主键 → resourceKey。主体、操作、对象和实例匹配后检查效果、状态和有效期；权限传播在对象关系中明确维护。</p><div class="permission-failure section-gap"><b>失败处理</b><span>页面／流程入口：阻止进入</span><span>列表查询：过滤无权实例</span><span>关系查询：停止无权分支</span><span>校验提示：${esc(r.failureMessage)}</span></div></div></section>`;}
function permissionResultView(){const r=permissionState.result;if(!r)return inf('选择当前模拟登录人、动作及查询实例，再执行校验。旧结果会在上下文、规则或来源变化后失效。');return `<div class="permission-result" role="status" aria-live="polite"><div class="between"><h3>${r.allowed?'允许访问':'拒绝访问'}</h3>${pill(r.allowed?'通过':'拒绝',r.allowed?'green':'red')}</div><p class="section-gap">${esc(r.reason)}</p>${r.steps?.length?`<div class="section-gap">${r.steps.map(s=>`<div class="permission-check-step"><span>${esc(s.label)}</span>${pill(s.allowed?'通过':'拒绝',s.allowed?'green':'red')}</div>`).join('')}</div>`:''}${r.context?`<details class="plain-details section-gap"><summary>查看运行时上下文</summary>${jsonView(r.context)}</details>`:''}${permissionCanEdit()&&r.matched?.length?`<details class="plain-details section-gap"><summary>命中的授权实例（${r.matched.length}）</summary>${jsonView(r.matched)}</details>`:''}</div>`;}
function permissionSampleLinks(){
 const cases=[['Team','团队','T001'],['Project','项目','P001'],['Process','流程单','F001']].filter(([id])=>typeof domainInScope!=='function'||modelAllowed(id,'VIEW_MODEL'));
 return `<div class="policy-samples"><span>校验已保存的规则</span>${cases.map(([id,title,key])=>btn(title+' '+key,'assertion-test','sm','',`data-id="${id}"`)).join('')}</div>`;
}
function permissionPreviewView(){const p=permissionState.preview,candidates=objects.filter(o=>!['PermissionList','PermissionType','OntologyObject','Person'].includes(o.id)&&(typeof domainInScope!=='function'||modelAllowed(o.id,'VIEW_MODEL')));if(typeof domainInScope==='function'){if(!candidates.length)return inf('当前业务域没有可校验的对象。');if(!candidates.some(o=>o.id===p.object))permissionHandleContext({dataset:{permissionContext:'object'},value:candidates[0].id});}const o=obj(p.object),c=permissionCapabilityForObject(p.object),mapped=permissionObjectBasis(c,p.action);return `<div class="permission-preview-layout"><section class="panel"><div class="panel-head"><h3>当前访问权限校验</h3></div><div class="panel-body">${permissionSampleLinks()}<div class="form-grid">${permissionControl('当前登录人（模拟）','userId',permissionState.userId,'select',permissionActors.map(a=>[a.id,a.id+' · '+a.name]))}${permissionControl('当前动作','action',p.action,'select',permissionTypes.filter(t=>t.enabled).map(t=>[t.permissionTypeId,t.name+' · '+t.permissionTypeId]))}${permissionControl('当前查询对象','object',p.object,'select',candidates.map(o=>[o.id,o.name+' · '+o.id]))}${permissionControl('当前实例主键','key',p.key,'text',[],o?'唯一编号：'+(o.props.find(x=>x.key)?.name||'未配置'):'')}${permissionControl('访问内容','property',p.property||'','select',[['','对象实例及流程提供的属性'],...(o?.props||[]).map(x=>[x.id,x.name+' · '+x.id])])}${permissionControl('校验时刻（模拟）','now',p.now,'text',[],'带时区时间，例如 2026-12-08T10:00:00+08:00')}</div><div class="permission-query-binding section-gap"><span class="tiny muted">本次自动匹配</span><b>${mapped?esc(mapped.objectName+' / '+mapped.objectId+' / 实例主键 '+mapped.keyProperty):'对象标识或实例主键无效'}</b><code>${esc(c?.id||'尚无对应取数能力')}</code></div><div class="row section-gap">${btn('执行权限校验','permission-check','primary','shield')}</div><div class="section-gap" data-permission-live-result>${permissionResultView()}</div></div></section><section class="panel"><div class="panel-head"><h3>物料是否已发布 · 查询演示</h3></div><div class="panel-body"><p class="tiny muted">分别校验 Material 和 ReleaseOrder 的对象实例行权限，只基于当前用户有权查看的数据回答。</p><div class="form-field section-gap"><label for="permission-question-material">物料编码</label><select id="permission-question-material" data-permission-question>${options(catalog.map(m=>[m.materialCode,m.materialCode+' · '+m.materialName]),permissionState.questionMaterial||'MAT-20260081')}</select></div><div class="row section-gap">${btn('查询发布情况','permission-ask','primary','search')}</div>${permissionState.answer?`<div class="permission-result section-gap" data-permission-answer role="status" aria-live="polite">${esc(permissionState.answer.answer)}${permissionState.answer.records?.length?`<details class="plain-details section-gap"><summary>有权查看的发布单</summary>${jsonView(permissionState.answer.records)}</details>`:''}</div>`:''}${inf('这里演示批量结果在内存中统一授权过滤，不逐字段请求权限服务。真实系统需要服务端查询下推或批量鉴权。')}</div></section></div>`;}
function permissionPage(){
 const s=permissionState,platform=s.section==='platform';
 const tabs=[['assertions','属性与组织关系断言'],['rule','权限清单断言'],['sources','权限数据接入'],['list','权限清单实例'],['preview','查询校验预览']];
 const tabBar=(items,current,action)=>items.map(([id,label])=>`<button role="tab" aria-selected="${current===id}" class="${action==='section'?'btn '+(current===id?'primary':''):'tab '+(current===id?'active':'')}" data-action="permission-${action}" data-id="${id}">${label}</button>`).join('');
 const views={rule:permissionRuleView,sources:permissionSourcesView,preview:permissionPreviewView,list:()=>`<section class="panel">${permissionListView()}</section>`,assertions:()=>typeof assertionView==='function'?assertionView():''};
 const content=platform?(typeof resourcePlatformView==='function'?resourcePlatformView():permissionPlatformView()):(views[s.tab]||views.assertions)();
 const links=[['OntologyObject','本体对象目录'],['PermissionList','权限清单本体'],['PermissionType','权限类型本体']].filter(([id])=>modelAllowed(id,'VIEW_MODEL')).map(([id,label])=>btn(label,'permission-open-object','','cube',`data-id="${id}"`)).join('');
 return header('权限管理','按业务域管理本体平台权限，维护系统连接器管理人员和本体平台管理员。',links,'本体平台 · 权限建设')+
 `<section class="panel permission-session"><div class="row"><span class="tiny muted">当前登录人（模拟）</span><select aria-label="当前登录人（模拟）" data-permission-context="userId">${options(permissionActors.map(a=>[a.id,a.id+' · '+a.name]),s.userId)}</select>${pill(domainDepartments.find(([id])=>id===permissionActors.find(a=>a.id===s.userId)?.department)?.[1]||'未分配部门')}</div><span class="tiny muted">本地演示 · 切换身份将放弃未保存的修改</span></section>
 <div class="permission-primary-tabs" role="tablist" aria-label="权限范围">${tabBar([['platform','本体平台权限'],['data','本体对象和属性权限']],s.section,'section')}</div>
 ${platform?'':`<div class="permission-secondary-tabs" role="tablist" aria-label="对象数据权限">${tabBar(tabs,s.tab,'tab')}</div>`}${content}
 <p class="session-note">平台授权和行权限断言保存在当前浏览器。第三方清单、关系与业务实例均为模拟数据，刷新后恢复示例。</p>`;
}
function permissionRuleError(r){if(!r.name?.trim()||!r.failureMessage?.trim())return '请填写规则名称和失败提示。';const fields=obj('PermissionList')?.props||[],values=Object.values(r.bindings||{});if(values.length!==5||new Set(values).size!==5||values.some(id=>!fields.some(p=>p.id===id)))return '请为每个运行时参数选择存在且不重复的权限清单属性。';return '';}
extraDrawers.permissionRule=function(){const d=state.drawer,r=d.draft;return frame('配置泛化权限规则','参数配置的是来源与匹配字段，不填写某个用户或实例的具体值。',`${inf('拒绝优先、未命中默认拒绝、校验异常不放行为固定安全行为，不提供关闭开关。')}<div class="form-grid section-gap">${field('规则名称','name',r.name)}${field('失败提示','failureMessage',r.failureMessage)}</div><h3 class="section-gap">运行时参数 → 权限清单属性</h3><div class="form-grid section-gap">${[['userId','当前登录人'],['action','当前动作'],['object','当前查询对象'],['key','当前实例主键'],['property','属性例外（来源已有时）']].map(([key,label])=>`<div class="form-field"><label for="permission-bind-${key}">${label}</label><select id="permission-bind-${key}" data-permission-rule-bind="${key}">${options(obj('PermissionList').props.map(p=>[p.id,p.name+' · '+p.id]),r.bindings[key])}</select></div>`).join('')}</div><div class="section-gap">${inf('授权对象标识不可为空；按四元组匹配，额外检查空间、范围、效果、状态和有效期。来源保留用于同步和追溯，不代替授权对象标识。')}</div>`,btn('保存规则','permission-save-rule','primary','check'),true);};
extraDrawers.permissionType=function(){const d=state.drawer,t=d.draft;return frame('权限类型实例','源系统动作归一化后使用这个稳定标识。',`<div class="form-grid">${field('权限类型编号','permissionTypeId',t.permissionTypeId)}${field('权限名称','name',t.name)}${field('业务说明','description',t.description,'textarea',[],'不影响业务域授权',true)}${field('状态','active',t.enabled?'启用':'停用','select',['启用','停用'])}</div>`,btn('保存类型实例','permission-save-type','primary','check'));};
extraDrawers.permissionRecord=function(){const r=state.drawer.record,properties=Object.fromEntries(obj('PermissionList').props.map(p=>[p.id,r[p.id]]));return frame('权限清单实例','规范化授权与来源记录，仅用于本地管理预览。',`${jsonView(properties)}<details class="plain-details section-gap"><summary>查看来源取数能力</summary><code>${esc(r.sourceCapability)}</code></details>`,'',true);};
Object.assign(actionsMap,{
 'permission-section':el=>{permissionState.section=el.dataset.id;render();},
 'permission-tab':el=>{permissionState.tab=el.dataset.id;render();},
 'permission-open-object':el=>{if(!modelAllowed(el.dataset.id,'VIEW_MODEL'))return toast('没有查看该对象模型的权限');state.domain='ALL';state.object=el.dataset.id;state.tab='props';navigate('objects');},
 'permission-edit-rule':()=>{if(permissionRequireEdit())openDrawer('permissionRule',permissionState.rule);},
 'permission-save-rule':()=>{if(!permissionRequireEdit()||state.drawer?.type!=='permissionRule')return;const r=state.drawer.draft,error=permissionRuleError(r);if(error)return errorDrawer(error);permissionState.rule={...structuredClone(r),revision:permissionState.rule.revision+1};permissionState.authorizationVersion++;permissionState.result=null;permissionState.answer=null;changed();log('权限规则',r.name,'成功','固定拒绝优先与默认拒绝；保存本地规则修订');closeOverlay(true);render();},
 'permission-check':()=>{permissionState.result=permissionEvaluate({...permissionState.preview,userId:permissionState.userId});log('权限校验','当前对象访问',permissionState.result.allowed?'通过':'拒绝',permissionState.result.reason);render();},
 'permission-ask':()=>{permissionState.answer=permissionAnswerMaterialRelease(permissionState.questionMaterial||'MAT-20260081');log('权限查询','物料发布情况',permissionState.answer.ok?'成功':'拒绝','只使用有权数据，本地模拟');render();},
 'permission-sync-all':()=>{if(!permissionRequireEdit())return;const results=permissionSyncSources();log('权限同步','全部权限来源',results.every(r=>r.ok)?'成功':'失败',results.map(r=>`${r.id}：${r.ok?r.count+' 条':r.error}`).join('；'));render();},
 'permission-sync-source':el=>{if(!permissionRequireEdit())return;const results=permissionSyncSources(el.dataset.id);log('权限同步',el.dataset.id,results.every(r=>r.ok)?'成功':'失败','按来源完整刷新，本地模拟');render();},
 'permission-record':el=>{const r=permissionState.rows.find(r=>r.sourceRecordId===el.dataset.id);if(r&&(typeof domainInScope==='function'?domainCanManage(obj(r.resourceObject)?.domain):permissionCanEdit()))openDrawer('permissionRecord',{}, {record:structuredClone(r),readonly:true});},
 'permission-add-type':()=>{if(permissionRequireEdit())openDrawer('permissionType',{permissionTypeId:'',name:'',description:'',enabled:true},{isNew:true});},
 'permission-edit-type':el=>{const t=permissionTypes.find(t=>t.permissionTypeId===el.dataset.id);if(t&&permissionRequireEdit())openDrawer('permissionType',t,{originalId:t.permissionTypeId});},
 'permission-save-type':()=>{if(!permissionRequireEdit()||state.drawer?.type!=='permissionType')return;const d=state.drawer,t=d.draft;if(!/^[A-Z][A-Z0-9_]*$/.test(t.permissionTypeId||'')||!t.name.trim())return errorDrawer('请填写大写动作标识和名称。');if(!d.isNew&&t.permissionTypeId!==d.originalId)return errorDrawer('已登记的权限类型请保留原标识。');if(d.isNew&&permissionTypes.some(x=>x.permissionTypeId===t.permissionTypeId))return errorDrawer('权限类型标识已存在。');const value={permissionTypeId:t.permissionTypeId,name:t.name,description:t.description||'',enabled:t.active?t.active==='启用':t.enabled};if(d.isNew)permissionTypes.push(value);else permissionTypes[permissionTypes.findIndex(x=>x.permissionTypeId===d.originalId)]=value;obj('PermissionType').count=permissionTypes.length;permissionState.authorizationVersion++;permissionState.result=null;permissionState.answer=null;changed();log('权限类型',value.name,'成功',value.enabled?'启用':'停用');closeOverlay(true);render();},
});
const permissionSharedTabBefore=sharedTab;
sharedTab=function(o){if(o.id==='OntologyObject'&&state.tab==='samples')return permissionObjectDirectoryView();if(o.id==='PermissionList'&&state.tab==='samples')return permissionListView();if(o.id==='PermissionType'&&state.tab==='samples')return permissionTypeView();if(o.id==='PermissionList'&&state.tab==='abilities')return permissionSourcesView();return permissionSharedTabBefore(o);};
const permissionValidateAbilityBefore=validateAbility;
validateAbility=function(c,isNew){if(c.object==='PermissionList'&&(c.sync?.write!=='replace'||c.cleaning?.invalid==='quarantine'))return '权限来源必须完整替换，异常时中止，不能使用部分或追加结果授权。';return permissionValidateAbilityBefore(c,isNew);};
const permissionSaveCapabilityBefore=actionsMap['save-capability'];
actionsMap['save-capability']=()=>{const d=state.drawer,id=d?.draft.id;permissionSaveCapabilityBefore();if(d&&!state.drawer){permissionState.authorizationVersion++;permissionState.result=null;permissionState.answer=null;if(ability(id)?.object==='PermissionList')permissionState.sources.delete(id);}};
for(const action of ['pipeline-sync-now','pipeline-sync-due']){const before=actionsMap[action];actionsMap[action]=()=>{const d=state.drawer,id=d?.draft.id,previous=capabilityPipelineStatus(id).runs[0];before();const run=capabilityPipelineStatus(id).runs[0];if(ability(id)?.object==='PermissionList'&&run&&run!==previous){permissionImportSource(id,{ok:run.status==='成功',normalized:run.normalized,error:run.error});drawOverlay();}};}
function permissionHandleContext(el){
 const key=el.dataset.permissionContext;if(!key)return false;const value=el.value;
 if(key==='userId'){if(!permissionActors.some(a=>a.id===value))return true;if(permissionState.userId!==value){cancelPolicy(domainPolicy);if(typeof assertionPolicy!=='undefined')resetAssertionDraft();permissionState.userId=value;}}
 else if(key==='object'){if(!obj(value)||typeof domainInScope==='function'&&!modelAllowed(value,'VIEW_MODEL'))return true;permissionState.preview.object=value;permissionState.preview.key=value==='Project'?'P001':String(permissionDemoRecords(value)[0]?.[obj(value).props.find(p=>p.key)?.id]||'');permissionState.preview.property='';}
 else if(['action','key','property','now'].includes(key))permissionState.preview[key]=value;
 permissionState.result=null;permissionState.answer=null;return true;
}
document.addEventListener('change',e=>{const el=e.target,d=state.drawer;if(permissionHandleContext(el)){render();return;}if(el.hasAttribute('data-permission-question')){permissionState.questionMaterial=el.value;permissionState.answer=null;render();return;}if(d?.type==='permissionRule'&&el.dataset.permissionRuleBind){d.draft.bindings[el.dataset.permissionRuleBind]=el.value;d.dirty=true;return;}});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.permissionContext&&['key','now'].includes(el.dataset.permissionContext)){permissionHandleContext(el);const host=document.querySelector?.('[data-permission-live-result]');if(host)host.textContent='上下文已修改，请重新校验';const answerHost=document.querySelector?.('[data-permission-answer]');if(answerHost)answerHost.hidden=true;}});
function permissionIsEditAction(action){return /^(add-|save-|delete-|edit-|create-)/.test(action)||['wizard-save','confirm-delete-config','object-release-revise','object-release-edit-info','object-release-save-info','object-release-relation-revise','object-release-confirm-discard','object-release-edit','object-release-publish','object-release-restore','scene-release-edit','scene-release-publish','scene-release-restore','cap-add-map','cap-remove-map','pipeline-sync-now','pipeline-sync-due'].includes(action);}
const permissionDeleteCapabilityBefore=actionsMap['delete-capability'];
actionsMap['delete-capability']=el=>{if(ability(el.dataset.id)?.object==='PermissionList')return toast('该权限来源被统一行权限使用，请先完成权限数据迁移');permissionDeleteCapabilityBefore(el);};
const permissionDeleteObjectBefore=actionsMap['delete-object'];
actionsMap['delete-object']=el=>{const id=el?.dataset.id||state.object;if(['PermissionList','PermissionType','OntologyObject'].includes(id))return toast('权限内置对象被泛化规则使用，不能直接删除');permissionDeleteObjectBefore(el);};
for(const action of Object.keys(actionsMap).filter(permissionIsEditAction)){const before=actionsMap[action];actionsMap[action]=el=>requirePolicyAction(action,el)?before(el):undefined;}
const permissionVisibleBefore=visible;
visible=o=>permissionVisibleBefore(o)&&modelAllowed(o.id,'VIEW_MODEL');
const domainObjectPage=pages.objects;
pages.objects=function(){
 if(!obj()||!visible(obj()))state.object=objects.find(visible)?.id;
 if(!obj())return header('本体对象','当前分类内没有可查看的对象模型。',btn('添加本体对象','add-object','primary','plus'));
 return domainObjectPage();
};
const domainLocalGraph=objectGraphModel;
objectGraphModel=function(id){
 const graph=domainLocalGraph(id);
 if(!modelAllowed(id,'VIEW_MODEL'))return {root:null,edges:[],neighbors:[],incoming:0,outgoing:0};
 const edges=graph.edges.filter(r=>modelAllowed(r.from,'VIEW_MODEL')&&modelAllowed(r.to,'VIEW_MODEL'));
 return {...graph,edges,neighbors:graph.neighbors.filter(o=>modelAllowed(o.id,'VIEW_MODEL')),incoming:edges.filter(r=>r.to===id).length,outgoing:edges.filter(r=>r.from===id).length};
};
const permissionRenderBefore=render;
render=function(){
 permissionRenderBefore();
 const root=document.getElementById('app');
 root.innerHTML=root.innerHTML.replace('<div class="avatar" title="平台管理员">管</div>',`<div class="avatar" title="当前模拟用户 ${esc(permissionState.userId)}">${esc(permissionState.userId.slice(-1))}</div>`);
 for(const button of root.querySelectorAll('button[data-action]:not([disabled])')){
   const action=button.dataset.action;
   if((permissionIsEditAction(action)||typeof resourceActionAllowed==='function'&&resourceActionAllowed(action,button)!==null)&&!policyActionAllowed(action,button)){
     button.disabled=true;button.title='当前身份无此操作权限';
   }
 }
};
pages.permissions=permissionPage;
nav[nav.length-1][1].push(['permissions','权限管理','shield']);
if(location.hash.slice(1)==='permissions')state.route='permissions';
render();
