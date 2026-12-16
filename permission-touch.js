/* 发布单 → 系统测试单 → 软件包。每层批量授权，仅使用本地样例。 */
'use strict';
const permissionTouchFixtures={
 releaseOrders:[{ID:'001',SUBJECT:'产品软件发布',PROJECT_CODE:'PRJ-2026-A',STATUS:'已发布'}],
 tests:[{TEST_ID:'ST-001',NAME:'系统功能测试',RELEASE_ID:'001',PACKAGE_REFS:['PKG-001','PKG-002']},{TEST_ID:'ST-002',NAME:'系统专项测试',RELEASE_ID:'001',PACKAGE_REFS:['PKG-003']}],
 packages:[{CODE:'PKG-001',NAME:'主程序软件包',VERSION:'V1.2.0'},{CODE:'PKG-002',NAME:'保密软件包',VERSION:'V2.0.0'},{CODE:'PKG-003',NAME:'专项验证软件包',VERSION:'V1.0.0'}]
};
const permissionTouchLayers=[
 {id:'irdms.releaseTests',object:'ReleaseOrder',label:'发布单',resource:'PRODUCT_RELEASE'},
 {id:'testing.querySystemTests',object:'SystemTestOrder',label:'系统测试单',resource:'SYSTEM_TEST'},
 {id:'software.queryPackages',object:'SoftwarePackage',label:'软件包',resource:'PACKAGE_QUERY'}
];
function permissionTouchSeed(){
 if(!obj('SystemTestOrder'))objects.push(sharedObject('SystemTestOrder','系统测试单','记录发布单关联的系统测试及被测软件包；来源权限独立于发布流程。',[
  prop('测试单编号','testOrderId','文本','测试管理接口','','ST-001',{key:true,required:true}),
  prop('测试名称','testName','文本','测试管理接口','','系统功能测试',{display:true}),
  prop('发布单编号','releaseOrderId','引用','测试管理接口','','001',{ref:'ReleaseOrder'}),
  prop('被测软件包编号集合','packageCodes','集合','测试管理接口','PACKAGE_REFS',['PKG-001','PKG-002'],{definition:'接口返回非空软件包编号的数组；不接受逗号分隔字符串，不从无权测试单继续查询'})
 ]));
 if(!obj('SoftwarePackage'))objects.push(sharedObject('SoftwarePackage','软件包','独立于软件物料，按包编号识别版本化软件包实例。',[
  prop('软件包编号','packageCode','文本','软管平台接口','','PKG-001',{key:true,required:true}),
  prop('软件包名称','packageName','文本','软管平台接口','','主程序软件包',{display:true}),
  prop('版本','version','文本','软管平台接口','','V1.2.0')
 ]));
 for(const r of [{name:'关联系统测试单',from:'ReleaseOrder',to:'SystemTestOrder',card:'一对多（1:N）',method:'字段关联',left:'releaseOrderId',right:'releaseOrderId'},{name:'测试软件包',from:'SystemTestOrder',to:'SoftwarePackage',card:'多对多（N:M）',method:'字段关联',left:'packageCodes',right:'packageCode'}])if(!relations.some(x=>x.from===r.from&&x.to===r.to))relations.push(r);
 if(!connector('testing'))systemConnectors.push(systemConnectionDraft({id:'testing',name:'测试管理系统',kind:'REST API',endpoint:'https://testing.example.invalid/api',auth:'secret/demo-testing-readonly',owner:'测试数据团队',desc:'系统测试单及对象授权（模拟）',enabled:true}));
 Object.assign(connector('software'),systemConnectionDraft(connector('software')));
 const definitions=[
  {id:'irdms.releaseTests',name:'查询发布单入口（模拟）',connector:'irdms',object:'ReleaseOrder',method:'数据库查询',connectionType:'database',resource:'PRODUCT_RELEASE_ORDER',tables:['PRODUCT_RELEASE_ORDER'],params:[['releaseOrderId','发布单编号','是']],maps:[outputMap('ID','ReleaseOrder.releaseOrderId'),outputMap('SUBJECT','ReleaseOrder.releaseSubject'),outputMap('PROJECT_CODE','ReleaseOrder.projectCode'),outputMap('STATUS','ReleaseOrder.status')]},
  {id:'testing.querySystemTests',name:'查询发布单的系统测试单（模拟）',connector:'testing',object:'SystemTestOrder',method:'GET',connectionType:'api',resource:'/system-tests',params:[['releaseOrderId','发布单编号','是']],maps:[outputMap('TEST_ID','SystemTestOrder.testOrderId'),outputMap('NAME','SystemTestOrder.testName'),outputMap('RELEASE_ID','SystemTestOrder.releaseOrderId'),outputMap('PACKAGE_REFS','SystemTestOrder.packageCodes')]},
  {id:'software.queryPackages',name:'批量查询被测软件包（模拟）',connector:'software',object:'SoftwarePackage',method:'POST 查询',connectionType:'api',resource:'/packages/batch',params:[['packageCodes','软件包编号数组','是']],maps:[outputMap('CODE','SoftwarePackage.packageCode'),outputMap('NAME','SoftwarePackage.packageName'),outputMap('VERSION','SoftwarePackage.version')]}
 ];
 for(const c of definitions)if(!ability(c.id))capabilities.push({...c,description:'跨来源关系查询样例；每层均使用统一行权限断言。',revision:1});
 for(const [source,object]of [['testing','SystemTestOrder'],['software','SoftwarePackage']]){
  const grant={subjectType:'USER',subjectId:'HZ001',permissionTypeId:'VIEW',resourceObject:object,resourceKind:'OBJECT',resourceProperty:'',status:'ACTIVE',validFrom:'2026-01-01T00:00:00+08:00',validTo:'2027-01-01T00:00:00+08:00',sourceSystem:source};
  permissionRawSources[source]=[{...grant,sourceRecordId:'allow-all',instanceScope:'ALL',resourceKey:'',effect:'ALLOW'},{...grant,sourceRecordId:'deny-instance',instanceScope:'INSTANCE',resourceKey:source==='testing'?'ST-002':'PKG-002',effect:'DENY'}];
  if(!ability(source+'.permissions'))capabilities.push({id:source+'.permissions',name:(source==='testing'?'测试对象':'软件包对象')+'权限同步（模拟）',connector:source,object:'PermissionList',method:'GET',connectionType:'api',resource:'/permissions/snapshot',params:[],maps:obj('PermissionList').props.map(p=>p.id==='sourceSystem'?{source:'',target:'PermissionList.sourceSystem',valueMode:'system',systemValue:'sourceSystem'}:outputMap(p.id,'PermissionList.'+p.id)),description:'原系统完整授权快照，使用普通字段映射接入权限清单。',revision:1,sync:{mode:'manual',intervalMinutes:30,write:'replace'},cleaning:{enabled:true,dropEmpty:false,duplicates:'reject',invalid:'stop',validate:true}});
 }
}
permissionTouchSeed();
function permissionTouchSample(id,params){
 if(id==='irdms.releaseTests')return {items:permissionTouchFixtures.releaseOrders.filter(r=>!params||r.ID===params.releaseOrderId)};
 if(id==='testing.querySystemTests')return {items:permissionTouchFixtures.tests.filter(r=>!params||r.RELEASE_ID===params.releaseOrderId)};
 if(id==='software.queryPackages')return {items:permissionTouchFixtures.packages.filter(r=>!params||Array.isArray(params.packageCodes)&&params.packageCodes.includes(r.CODE))};
 return undefined;
}
const permissionTouchSampleBefore=capabilityPipelineSample;
capabilityPipelineSample=function(c){return permissionTouchSample(c.id)||permissionTouchSampleBefore(c);};
const permissionTouchCallBefore=callCapability;
callCapability=function(id,params={},failure='正常',fixture,sampleResponse){return permissionTouchCallBefore(id,params,failure,fixture,sampleResponse===undefined?permissionTouchSample(id,params):sampleResponse);};
permissionSyncSources('testing.permissions');permissionSyncSources('software.permissions');
const permissionTouchDemoBefore=permissionDemoRecords;
permissionDemoRecords=function(id){
 if(id==='ReleaseOrder')return [...permissionTouchDemoBefore(id),...permissionTouchFixtures.releaseOrders.map(r=>({releaseOrderId:r.ID,releaseSubject:r.SUBJECT,projectCode:r.PROJECT_CODE,status:r.STATUS}))];
 if(id==='SystemTestOrder')return permissionTouchFixtures.tests.map(r=>({testOrderId:r.TEST_ID,testName:r.NAME,releaseOrderId:r.RELEASE_ID,packageCodes:r.PACKAGE_REFS}));
 if(id==='SoftwarePackage')return permissionTouchFixtures.packages.map(r=>({packageCode:r.CODE,packageName:r.NAME,version:r.VERSION}));
 return permissionTouchDemoBefore(id);
};
const permissionTouchPropBefore=propDrawer;
propDrawer=function(){
 let html=permissionTouchPropBefore();const p=state.drawer?.draft;if(p?.type!=='集合')return html;
 html=html.replace('<select id="f-type" data-field="type">','<select id="f-type" data-field="type">'+options([['集合','编号集合（JSON 数组）']],'集合'));
 if(p.sample===undefined)html=html.replace(/(<input id="f-sample"[^>]* value=")[^"]*"/,(all,start)=>start+esc(JSON.stringify(p.value??[]))+'"');
 return html;
};
const permissionTouchTransformBefore=transformedValue;
transformedValue=function(p){if(p.type!=='集合')return permissionTouchTransformBefore(p);const value=p.sample??p.value;if(Array.isArray(value))return structuredClone(value);try{return JSON.parse(value);}catch{return value;}};
const permissionTouchSampleValidBefore=validSample;
validSample=function(value,type){return type==='集合'?Array.isArray(value)&&value.every(code=>typeof code==='string'&&!!code.trim()):permissionTouchSampleValidBefore(value,type);};
const permissionTouchPipelineValidBefore=capabilityPipelineValueValid;
capabilityPipelineValueValid=function(value,type){return type==='集合'?validSample(value,type):permissionTouchPipelineValidBefore(value,type);};
const permissionTouchSnapshots=new WeakMap();
function permissionTouchFingerprint(){
 const sources=['irdms','testing','software'];
 return JSON.stringify({actor:permissionState.userId,actors:permissionActors,domains:domainPolicy.saved,context:permissionState.preview,version:permissionState.authorizationVersion,rule:permissionState.rule,types:permissionTypes,grants:permissionState.rows,sources:[...permissionState.sources],connectors:sources.map(id=>connector(id)),queries:capabilities.filter(c=>permissionTouchLayers.some(l=>l.id===c.id)||c.object==='PermissionList'&&sources.includes(c.connector)),directory:permissionObjectRecords(),schema:permissionTouchLayers.map(l=>obj(l.object)?.props)});
}
function permissionTouchRun(releaseOrderId='001'){
 const fingerprint=permissionTouchFingerprint(),stages=[],nodes=[];
 const result=(status,answer,packages=[])=>{const r={status,answer,packages,stages,nodes,releaseOrderId};permissionTouchSnapshots.set(r,fingerprint);return r;};
 const stale=()=>{const r={status:'stale',answer:'权限或身份在查询期间发生变化，旧结果已丢弃，请重新运行。',packages:[],stages:[],nodes:[]};permissionTouchSnapshots.set(r,permissionTouchFingerprint());return r;};
 const failed=()=>result('error','权限校验或取数异常，本次查询未能完成，请检查来源并重新运行。');
 if(typeof releaseOrderId!=='string'||!releaseOrderId.trim())return failed();
 function query(layer,params){
  const m=permissionObjectBasis(ability(layer.id),'VIEW'),r=permissionQuery(layer.id,params,'VIEW');
  if(fingerprint!==permissionTouchFingerprint())return {stale:true};
  stages.push({capability:layer.id,object:layer.object,label:layer.label,source:ability(layer.id)?.connector,objectId:m?.objectId||layer.object,ruleId:permissionState.rule.id,status:r.ok?'checked':'error',...(permissionCanEdit()?{objectId:m?.objectId,plan:r.plan,error:r.error}:{})});
  if(r.ok){const visible=new Set(r.records.map(x=>x.identity));for(const d of r.decisions||[])nodes.push({stage:layer.id,key:d.key,status:d.allowed?'allowed':'denied',reason:d.reason,matched:d.matched,...(d.inherited?{inherited:d.inherited}:{})});if(!r.decisions)for(const row of r.records)nodes.push({stage:layer.id,key:row.properties[obj(layer.object).props.find(p=>p.key).id],status:'allowed'});for(const n of nodes.filter(n=>n.stage===layer.id&&n.status==='allowed'))if(!visible.has(layer.object+':'+n.key))n.status='denied';}
  return r;
 }
 try{
  const root=query(permissionTouchLayers[0],{releaseOrderId});if(root.stale)return stale();if(!root.ok)return failed();
  if(!root.records.some(r=>r.properties.releaseOrderId===releaseOrderId))return result('blocked','当前发布单不可访问，已停止后续关系查询。');
  const tests=query(permissionTouchLayers[1],{releaseOrderId});if(tests.stale)return stale();if(!tests.ok)return failed();
  const accessible=tests.records.filter(r=>r.properties.releaseOrderId===releaseOrderId),links=new Map();
  for(const {properties:t}of accessible){if(!Array.isArray(t.packageCodes)||t.packageCodes.some(code=>typeof code!=='string'||!code.trim()))return failed();for(const code of new Set(t.packageCodes)){if(!links.has(code))links.set(code,new Map());links.get(code).set(t.testOrderId,{id:t.testOrderId,name:t.testName});}}
  if(!links.size)return result('complete','在你有权查看的发布单和系统测试单范围内，未找到关联的软件包记录。');
  const packages=query(permissionTouchLayers[2],{packageCodes:[...links.keys()]});if(packages.stale)return stale();if(!packages.ok)return failed();
  const found=new Map();for(const {properties:p}of packages.records)if(links.has(p.packageCode))found.set(p.packageCode,{...p,testOrders:[...links.get(p.packageCode).values()]});
  const visible=[...found.values()];
  return result('complete',visible.length?'在你有权查看的发布单、系统测试单与软件包范围内，发布单 '+releaseOrderId+' 关联的被测软件包为：'+visible.map(p=>p.packageCode+'（'+(p.packageName||'软件包')+'，'+(p.version||'版本未提供')+'）').join('、')+'。':'在你有权查看的发布单、系统测试单与软件包范围内，未找到可访问的关联软件包记录。',visible);
 }catch{return fingerprint!==permissionTouchFingerprint()?stale():failed();}
}
function permissionConfigurationView(){
 const steps=[['01','权限数据接入','各系统权限表／API → 权限清单。归一化动作、允许／拒绝、实例／项目范围；不改变源系统授权。','permission-tab','sources'],['02','本体对象与关系','目录提供稳定对象标识；需要继承权限时，到对象关系中维护父子和传播操作。','to-relations',''],['03','泛化规则统一校验','登录人 + 操作 + 对象标识 + 实例主键，匹配有效授权。拒绝优先，未命中时还会检查人员断言与传播。','permission-edit-rule',''],['04','查询校验预览','每层批量校验，只沿有权实例扩展关系；无权分支停止，最终回答限定在可访问范围内。','permission-tab','preview']];
 return '<section class="panel permission-configuration"><div class="panel-head"><div><h3>权限配置过程</h3><p class="tiny muted section-gap">接入一次 · 对象标识自动取值 · 泛化规则复用</p></div></div><ol class="permission-config-steps">'+steps.map(([number,title,description,action,id])=>'<li><span class="permission-step-number">'+number+'</span><div><h4>'+title+'</h4><p>'+description+'</p>'+btn(title==='本体对象与关系'?'查看对象关系':title==='泛化规则统一校验'?'配置规则':'查看'+title,action,'sm','',id?'data-id="'+id+'"':'')+'</div></li>').join('')+'</ol><div class="panel-body permission-config-note">来源系统授权 → 权限清单实例；本体对象目录 → objectId → 权限清单授权对象标识；两者由同一泛化规则在运行时匹配。属性随本次取数的数据投影开放，不再增加必填属性模板。</div></section>';
}
function permissionTouchResultView(r){
 if(!r)return inf('运行示例后展示逐层授权与可见软件包。每层最多调用一次业务取数能力，不逐实例或逐属性请求。');
 if(permissionTouchSnapshots.get(r)!==permissionTouchFingerprint())return inf('身份、来源或权限配置已变化，旧结果已撤销，请重新运行。','amber');
 const editor=permissionCanEdit();
 const columns=permissionTouchLayers.map((layer,index)=>{const stage=r.stages.find(s=>s.capability===layer.id),branch=r.nodes.filter(n=>n.stage===layer.id&&(editor||n.status==='allowed'));return '<section class="permission-touch-stage"><div class="permission-touch-stage-head"><span class="permission-step-number">0'+(index+1)+'</span><div><h4>'+layer.label+'</h4><span class="tiny muted">'+esc(permissionSourceName(ability(layer.id)?.connector))+'</span></div>'+pill(stage?stage.status==='error'?'异常':'已校验':'未触达',stage?.status==='error'?'red':stage?'blue':'')+'</div><div class="permission-touch-resource"><span>授权对象标识</span><code>'+esc(stage?.objectId||layer.object)+'</code><small>'+esc(stage?.ruleId||permissionState.rule.id)+' · VIEW</small></div><div class="permission-touch-nodes">'+(branch.map(n=>'<div class="permission-touch-node '+(n.status==='denied'?'is-denied':'')+'"><div class="between"><code>'+esc(n.key||'无有效编号')+'</code>'+pill(n.status==='denied'?'停止该分支':'允许',n.status==='denied'?'red':'green')+'</div>'+(editor?'<p>'+esc(n.reason||'命中有效允许授权')+'</p>':'')+'</div>').join('')||'<p class="tiny muted">'+(stage?'没有可访问的实例':'前一层未通过或没有合法关联，不继续取数')+'</p>')+'</div>'+btn('查看取数配置','edit-capability','sm','', 'data-id="'+layer.id+'" '+(editor?'':'disabled'))+'</section>';}).join('');
 return '<div class="permission-touch-result" role="status" aria-live="polite"><div class="permission-touch-stages">'+columns+'</div><div class="permission-touch-answer"><span class="tiny muted">'+(r.status==='complete'?'限定可访问范围的回答':'本次查询结果')+'</span><p>'+esc(r.answer)+'</p></div>'+(r.packages.length?'<div class="table-wrap"><table class="config-table"><thead><tr><th>可见软件包</th><th>版本</th><th>来自有权测试单</th></tr></thead><tbody>'+r.packages.map(p=>'<tr><td class="field-name">'+esc(p.packageName||'软件包')+'<small>'+esc(p.packageCode)+'</small></td><td>'+esc(p.version||'—')+'</td><td>'+p.testOrders.map(t=>esc(t.id)+' · '+esc(t.name||'系统测试')).join('<br>')+'</td></tr>').join('')+'</tbody></table></div>':'')+'<p class="tiny muted permission-touch-footnote">'+(editor?'配置人员可核对被拒绝实例的编号和判定原因；不展示其业务详情，也不沿无权测试单获取软件包。':'只展示可访问的实例与关系，不公开被过滤实例的编号、数量或授权明细。')+'</p></div>';
}
function permissionTouchView(){
 if(permissionState.touchResult&&permissionTouchSnapshots.get(permissionState.touchResult)!==permissionTouchFingerprint())permissionState.touchResult=null;
 return '<section class="panel permission-touch"><div class="panel-head between"><div><span class="permission-eyebrow">CROSS-SYSTEM ACCESS TRACE</span><h3>发布单 → 系统测试单 → 软件包</h3><p class="tiny muted section-gap">沿关系查询，每跨一个来源，按对象标识重新校验实例行权限。</p></div>'+pill('本地模拟','amber')+'</div><div class="panel-body"><div class="permission-touch-question"><div><span class="tiny muted">示例问题 · 发布单 001</span><h4>001 发布单中的系统测试单测试的软件包有哪些？</h4></div>'+btn('运行权限触达','permission-touch-run','primary','play')+'</div><p class="tiny muted section-gap">使用页面顶部当前模拟登录人及校验时刻；查询动作为 VIEW。模型编辑权限不替代任一业务来源授权。</p><div class="section-gap" data-permission-touch-result>'+permissionTouchResultView(permissionState.touchResult)+'</div></div></section>';
}
actionsMap['permission-touch-run']=()=>{permissionState.touchResult=permissionTouchRun('001');log('权限触达','发布单关联软件包',permissionState.touchResult.status==='complete'?'成功':'停止','仅使用当前授权范围；本地模拟');render();};
const permissionTouchRuleBefore=permissionRuleView;
permissionRuleView=function(){return permissionConfigurationView()+permissionTouchRuleBefore();};
const permissionTouchPreviewBefore=permissionPreviewView;
permissionPreviewView=function(){return permissionTouchPreviewBefore()+permissionTouchView();};
document.addEventListener('input',e=>{if(e.target.dataset.permissionContext){permissionState.touchResult=null;const host=document.querySelector?.('[data-permission-touch-result]');if(host)host.textContent='上下文已修改，旧结果已撤销，请重新运行';}});
render();
